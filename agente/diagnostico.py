#!/usr/bin/env python3
"""
diagnostico.py — lê o cérebro do maestral e aponta o que está duplicado.

NÃO ALTERA NADA. Só lê e relata.

O que ele confere:
  • partes (módulos) com o mesmo nome ou nome muito parecido
  • ligações repetidas entre as mesmas duas partes
  • ligações apontando para parte que não existe mais (órfãs)
  • delegações repetidas (mesma origem, destino e tarefa)
  • delegações apontando para parte inexistente
  • temas de estudo repetidos na mesma parte
  • sugestões pendentes duplicadas
  • nomes que o motor criou sozinho (Canal de X, Auxiliar de X, Controle de X)

Uso:
    python3 diagnostico.py                 # só relata
    python3 diagnostico.py --json          # saída em JSON, para o app
"""

import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.request

POCKETBASE = os.environ.get("MAESTRAL_PB", "http://127.0.0.1:8090")
COLECAO = "cerebro_estado"


# ---------------------------------------------------------------------------
# leitura
# ---------------------------------------------------------------------------


def ler_estado() -> dict:
    """Busca o cérebro no PocketBase. Levanta erro legível se não der."""
    url = f"{POCKETBASE}/api/collections/{COLECAO}/records?sort=-updated&perPage=50"
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            dados = json.loads(r.read().decode("utf-8"))
    except urllib.error.URLError as e:
        raise RuntimeError(
            f"não falei com o PocketBase em {POCKETBASE}: {e}. "
            "Ele está rodando? (launchctl kickstart -k gui/$(id -u)/br.com.maestral.pocketbase)"
        )
    except json.JSONDecodeError:
        raise RuntimeError("o PocketBase respondeu em formato inesperado")

    for item in dados.get("items", []):
        estado = item.get("estado")
        if estado and isinstance(estado.get("modules"), list):
            return estado

    raise RuntimeError(
        "o PocketBase respondeu, mas não achei nenhum cérebro salvo "
        f"na coleção '{COLECAO}'."
    )


# ---------------------------------------------------------------------------
# utilidades
# ---------------------------------------------------------------------------


def normalizar(texto: str) -> str:
    """Minúsculo, sem acento, sem espaço sobrando. Para comparar nomes."""
    if not texto:
        return ""
    sem_acento = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", sem_acento).strip().lower()


def nomes_gerados(nome: str) -> bool:
    """Nomes que o motor inventa quando processa o mesmo pedido duas vezes."""
    padroes = [
        r"^canal de ",
        r"^auxiliar de ",
        r"^controle de ",
        r"^suporte a: ",
        r"^parte nova",
        r"^canal da entropia$",
        r"^canal de rodas$",
    ]
    n = normalizar(nome)
    return any(re.search(p, n) for p in padroes)


def chave_par(a: str, b: str) -> tuple[str, str]:
    """Par ordenado: A-B e B-A são a mesma ligação."""
    return tuple(sorted([a, b]))


# ---------------------------------------------------------------------------
# verificações
# ---------------------------------------------------------------------------


def diagnosticar(estado: dict) -> dict:
    modules = estado.get("modules", []) or []
    connections = estado.get("connections", []) or []
    delegations = estado.get("delegations", []) or []
    topics = estado.get("learningTopics", []) or []
    suggestions = estado.get("suggestions", []) or []

    ids = {m.get("id") for m in modules if m.get("id")}
    por_id = {m.get("id"): m for m in modules if m.get("id")}

    achados = []

    # ---- 1. partes com nome repetido ----
    vistos = {}
    for m in modules:
        chave = normalizar(m.get("name", ""))
        if not chave:
            continue
        vistos.setdefault(chave, []).append(m)

    for chave, lista in vistos.items():
        if len(lista) > 1:
            achados.append(
                {
                    "tipo": "parte_duplicada",
                    "gravidade": "alta",
                    "titulo": f"Parte repetida: {lista[0].get('name')}",
                    "detalhe": f"{len(lista)} partes com o mesmo nome.",
                    "ids": [m.get("id") for m in lista],
                    "nomes": [m.get("name") for m in lista],
                    "acao": "Manter uma e remover as outras. As ligações das removidas somem com elas.",
                }
            )

    # ---- 2. nomes que o motor gerou sozinho ----
    gerados = [m for m in modules if nomes_gerados(m.get("name", ""))]
    if gerados:
        achados.append(
            {
                "tipo": "parte_gerada",
                "gravidade": "media",
                "titulo": f"{len(gerados)} parte(s) com nome que o motor inventa",
                "detalhe": "Nascem quando o motor processa o mesmo pedido mais de uma vez.",
                "ids": [m.get("id") for m in gerados],
                "nomes": [m.get("name") for m in gerados],
                "acao": "Você decide. Não são duplicatas por definição — podem ser úteis.",
            }
        )

    # ---- 3. ligações repetidas ----
    pares = {}
    for c in connections:
        a, b = c.get("fromModuleId"), c.get("toModuleId")
        if not a or not b:
            continue
        pares.setdefault(chave_par(a, b), []).append(c)

    for par, lista in pares.items():
        if len(lista) > 1:
            nomes = [por_id.get(x, {}).get("name", x) for x in par]
            achados.append(
                {
                    "tipo": "ligacao_duplicada",
                    "gravidade": "alta",
                    "titulo": f"Ligação repetida: {nomes[0]} ↔ {nomes[1]}",
                    "detalhe": f"{len(lista)} ligações entre as mesmas duas partes.",
                    "ids": [c.get("id") for c in lista],
                    "acao": "Manter uma. As outras não acrescentam nada ao mapa.",
                }
            )

    # ---- 4. ligações órfãs ----
    orfas = [
        c
        for c in connections
        if (c.get("fromModuleId") not in ids) or (c.get("toModuleId") not in ids)
    ]
    if orfas:
        achados.append(
            {
                "tipo": "ligacao_orfa",
                "gravidade": "media",
                "titulo": f"{len(orfas)} ligação(ões) apontando para parte que não existe",
                "detalhe": "Sobraram de alguma parte que foi removida.",
                "ids": [c.get("id") for c in orfas],
                "acao": "Remover: não ligam nada a nada.",
            }
        )

    # ---- 5. delegações repetidas ----
    dels = {}
    for d in delegations:
        chave = (
            d.get("fromModuleId"),
            d.get("toModuleId"),
            normalizar(d.get("taskTitle", "")),
        )
        if not chave[0] or not chave[1]:
            continue
        dels.setdefault(chave, []).append(d)

    for chave, lista in dels.items():
        if len(lista) > 1:
            de = por_id.get(chave[0], {}).get("name", chave[0])
            para = por_id.get(chave[1], {}).get("name", chave[1])
            achados.append(
                {
                    "tipo": "delegacao_duplicada",
                    "gravidade": "alta",
                    "titulo": f"Delegação repetida: {de} → {para}",
                    "detalhe": f'{len(lista)} delegações da mesma tarefa ("{chave[2]}").',
                    "ids": [d.get("id") for d in lista],
                    "acao": "Manter uma.",
                }
            )

    # ---- 6. delegações órfãs ----
    dels_orfas = [
        d
        for d in delegations
        if (d.get("fromModuleId") not in ids) or (d.get("toModuleId") not in ids)
    ]
    if dels_orfas:
        achados.append(
            {
                "tipo": "delegacao_orfa",
                "gravidade": "media",
                "titulo": f"{len(dels_orfas)} delegação(ões) apontando para parte que não existe",
                "detalhe": "Sobraram de alguma parte que foi removida.",
                "ids": [d.get("id") for d in dels_orfas],
                "acao": "Remover.",
            }
        )

    # ---- 7. temas repetidos na mesma parte ----
    temas = {}
    for t in topics:
        chave = (t.get("moduleId"), normalizar(t.get("title", "")))
        if not chave[1]:
            continue
        temas.setdefault(chave, []).append(t)

    for chave, lista in temas.items():
        if len(lista) > 1:
            mod = por_id.get(chave[0], {}).get("name", chave[0])
            achados.append(
                {
                    "tipo": "tema_duplicado",
                    "gravidade": "media",
                    "titulo": f'Tema repetido em {mod}: "{chave[1]}"',
                    "detalhe": f"{len(lista)} temas iguais na mesma parte.",
                    "ids": [t.get("id") for t in lista],
                    "acao": "Manter um e juntar o progresso.",
                }
            )

    # ---- 8. sugestões pendentes duplicadas ----
    sug = {}
    for s in suggestions:
        if s.get("status") != "pendente":
            continue
        chave = (s.get("type"), normalizar(s.get("title", "")))
        sug.setdefault(chave, []).append(s)

    for chave, lista in sug.items():
        if len(lista) > 1:
            achados.append(
                {
                    "tipo": "sugestao_duplicada",
                    "gravidade": "baixa",
                    "titulo": f"Sugestão repetida: {lista[0].get('title')}",
                    "detalhe": f"{len(lista)} sugestões pendentes iguais.",
                    "ids": [s.get("id") for s in lista],
                    "acao": "Recusar as repetidas. Só uma precisa ser decidida.",
                }
            )

    # ---- resumo ----
    contagem = {}
    for a in achados:
        contagem[a["gravidade"]] = contagem.get(a["gravidade"], 0) + 1

    return {
        "ok": True,
        "resumo": {
            "partes": len(modules),
            "ligacoes": len(connections),
            "delegacoes": len(delegations),
            "temas": len(topics),
            "sugestoes": len(suggestions),
            "problemas": len(achados),
            "por_gravidade": contagem,
        },
        "achados": achados,
        "origem": f"leitura de {POCKETBASE}/{COLECAO}",
    }


def main() -> None:
    so_json = "--json" in sys.argv
    try:
        estado = ler_estado()
    except RuntimeError as e:
        if so_json:
            print(json.dumps({"ok": False, "erro": str(e)}, ensure_ascii=False))
        else:
            print(f"ERRO: {e}")
        sys.exit(1)

    resultado = diagnosticar(estado)

    if so_json:
        print(json.dumps(resultado, ensure_ascii=False, indent=2))
        return

    r = resultado["resumo"]
    print("DIAGNOSTICO DO CEREBRO")
    print("=" * 46)
    print(f"  partes ....... {r['partes']}")
    print(f"  ligacoes ..... {r['ligacoes']}")
    print(f"  delegacoes ... {r['delegacoes']}")
    print(f"  temas ........ {r['temas']}")
    print(f"  sugestoes .... {r['sugestoes']}")
    print()

    if not resultado["achados"]:
        print("Nada duplicado. O cerebro esta limpo.")
        return

    ordem = {"alta": 0, "media": 1, "baixa": 2}
    achados = sorted(resultado["achados"], key=lambda a: ordem.get(a["gravidade"], 9))

    print(f"{r['problemas']} PROBLEMA(S) ENCONTRADO(S)")
    print()
    for a in achados:
        marca = {"alta": "[!!]", "media": "[! ]", "baixa": "[. ]"}.get(a["gravidade"], "[  ]")
        print(f"{marca} {a['titulo']}")
        print(f"     {a['detalhe']}")
        if a.get("nomes"):
            for n in a["nomes"]:
                print(f"       - {n}")
        print(f"     o que fazer: {a['acao']}")
        print()

    print("-" * 46)
    print("Nada foi alterado. Este relatorio so leu.")
    print("Para corrigir, e preciso decidir item por item.")


if __name__ == "__main__":
    main()
