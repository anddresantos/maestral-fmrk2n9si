#!/usr/bin/env python3
"""
corrigir.py — corrige o que o diagnostico.py encontrou.

REGRA: nada acontece sem confirmação. Sem flag, ele só mostra o plano.
Com --aplicar, ele grava um backup do cérebro ANTES de tocar em qualquer coisa.

O que ele corrige, em ordem segura:

  1. PARTES REPETIDAS (mesmo nome)
     Mantém a que tem mais vínculos (ligações + delegações + temas).
     Os vínculos das outras passam para a que fica; não se perde nada.
     Depois remove as repetidas.

  2. LIGAÇÕES REPETIDAS (mesmo par, A↔B)
     Mantém a mais antiga, remove as outras.

  3. LIGAÇÕES ÓRFÃS (apontam para parte que não existe)
     Remove.

  4. TEMAS REPETIDOS (mesmo título na mesma parte)
     Mantém o de maior progresso, soma as sessões, mantém a última data
     de estudo. Depois remove os outros.

  5. DELEGAÇÕES ÓRFÃS
     Remove.

O que ele NÃO faz sozinho:
  • apagar partes com nome gerado (Canal de X, Auxiliar de X) — você decide
  • apagar qualquer coisa de que ele não tenha certeza

Uso:
    python3 corrigir.py                    # mostra o plano, não altera
    python3 corrigir.py --aplicar          # faz backup e corrige
"""

import json
import os
import shutil
import sys
import time
import unicodedata
from urllib.error import URLError
from urllib.request import Request, urlopen

POCKETBASE = os.environ.get("MAESTRAL_PB", "http://127.0.0.1:8090")
COLECAO = "cerebro_estado"
PASTA_BACKUP = os.path.expanduser("~/.maestral/backups-cerebro")


# ---------------------------------------------------------------------------
# leitura e escrita
# ---------------------------------------------------------------------------


def ler_registro() -> tuple[str, dict, dict]:
    """Devolve (id_do_registro, estado, item_completo)."""
    url = f"{POCKETBASE}/api/collections/{COLECAO}/records?sort=-updated&perPage=50"
    try:
        with urlopen(url, timeout=10) as r:
            dados = json.loads(r.read().decode("utf-8"))
    except URLError as e:
        raise RuntimeError(f"não falei com o PocketBase em {POCKETBASE}: {e}")
    except json.JSONDecodeError:
        raise RuntimeError("o PocketBase respondeu em formato inesperado")

    for item in dados.get("items", []):
        estado = item.get("estado")
        if estado and isinstance(estado.get("modules"), list):
            return item["id"], estado, item

    raise RuntimeError(f"nenhum cérebro salvo na coleção '{COLECAO}'")


def gravar(registro_id: str, estado: dict) -> None:
    url = f"{POCKETBASE}/api/collections/{COLECAO}/records/{registro_id}"
    corpo = json.dumps({"estado": estado}, ensure_ascii=False).encode("utf-8")
    req = Request(url, data=corpo, method="PATCH")
    req.add_header("Content-Type", "application/json")
    try:
        with urlopen(req, timeout=15) as r:
            if r.status not in (200, 204):
                raise RuntimeError(f"o PocketBase respondeu {r.status}")
    except URLError as e:
        raise RuntimeError(f"falha ao gravar no PocketBase: {e}")


# ---------------------------------------------------------------------------
# utilidades
# ---------------------------------------------------------------------------


def normalizar(texto: str) -> str:
    if not texto:
        return ""
    t = unicodedata.normalize("NFKD", texto)
    t = "".join(c for c in t if not unicodedata.combining(c))
    return " ".join(t.split()).strip().lower()


def backup(estado: dict) -> str:
    os.makedirs(PASTA_BACKUP, exist_ok=True)
    nome = time.strftime("cerebro-antes-%Y%m%d-%H%M%S.json")
    caminho = os.path.join(PASTA_BACKUP, nome)
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(estado, f, ensure_ascii=False, indent=2)
    return caminho


def vinculos_de(mod_id: str, estado: dict) -> int:
    c = sum(
        1
        for x in estado.get("connections", [])
        if x.get("fromModuleId") == mod_id or x.get("toModuleId") == mod_id
    )
    d = sum(
        1
        for x in estado.get("delegations", [])
        if x.get("fromModuleId") == mod_id or x.get("toModuleId") == mod_id
    )
    t = sum(1 for x in estado.get("learningTopics", []) if x.get("moduleId") == mod_id)
    return c + d + t


# ---------------------------------------------------------------------------
# o que este script conserta, e o que ele deixa para o usuário
# ---------------------------------------------------------------------------

# Tipos que ele resolve sozinho.
TIPOS_CORRIGIVEIS = {
    "parte_duplicada",
    "ligacao_duplicada",
    "ligacao_orfa",
    "delegacao_duplicada",
    "delegacao_orfa",
    "tema_duplicado",
    "sugestao_duplicada",
}

# Tipos que ele NÃO toca de propósito: exigem decisão do usuário.
TIPOS_MANUAIS = {
    "parte_gerada": (
        "parte com nome que o motor inventou (Auxiliar de, Canal de, Controle de): "
        "pode ser útil. Não removo sem você dizer qual."
    ),
}


def previa() -> dict:
    """
    O plano, sem aplicar nada. É o que a tela mostra antes do botão final.

    Existe porque o botão antigo prometia consertar tudo o que o diagnóstico
    achava, inclusive o que este script não mexe — e clicar não fazia nada.
    """
    try:
        _, estado, _ = ler_registro()
    except RuntimeError as e:
        return {"erro": str(e)}

    acoes = planejar(estado)

    achados_manuais = []
    # nomes gerados, que ficam para o usuário
    grupos: dict[str, list[str]] = {}
    for m in estado.get("modules", []):
        nome = m.get("name", "")
        chave = normalizar(nome)
        if not chave:
            continue
        gerado = any(
            chave.startswith(p)
            for p in ("canal de ", "auxiliar de ", "controle de ", "suporte a: ")
        ) or chave in ("canal da entropia", "canal de rodas")
        if gerado:
            grupos.setdefault(nome, []).append(m.get("id", ""))

    for nome, ids in grupos.items():
        achados_manuais.append(
            {
                "tipo": "parte_gerada",
                "nome": nome,
                "ids": ids,
                "quantidade": len(ids),
                "por_que_nao": TIPOS_MANUAIS["parte_gerada"],
            }
        )

    return {
        "ok": True,
        "resumo_antes": resumo(estado),
        "corrigiveis": len(acoes),
        "acoes": acoes,
        "manuais": achados_manuais,
        "pasta_backup": PASTA_BACKUP,
    }


# ---------------------------------------------------------------------------
# correções
# ---------------------------------------------------------------------------


def juntar_partes(estado: dict) -> list[str]:
    """Parte repetida: mantém a mais conectada e move os vínculos."""
    grupos: dict[str, list[dict]] = {}
    for m in estado.get("modules", []):
        chave = normalizar(m.get("name", ""))
        if chave:
            grupos.setdefault(chave, []).append(m)

    acoes = []
    remover: set[str] = set()

    for chave, lista in grupos.items():
        if len(lista) < 2:
            continue

        # mantém a que tem mais vínculos; empate: a mais antiga
        ordenada = sorted(
            lista,
            key=lambda m: (-vinculos_de(m.get("id", ""), estado), m.get("id", "")),
        )
        fica = ordenada[0]
        saem = ordenada[1:]

        for velha in saem:
            velha_id = velha.get("id")
            if not velha_id:
                continue
            remover.add(velha_id)
            # conta ANTES de mover (depois de mover o numero some)
            quantos = vinculos_de(velha_id, estado)

            # ligações da velha passam para a que fica
            for c in estado.get("connections", []):
                if c.get("fromModuleId") == velha_id:
                    c["fromModuleId"] = fica["id"]
                if c.get("toModuleId") == velha_id:
                    c["toModuleId"] = fica["id"]

            # delegações também
            for d in estado.get("delegations", []):
                if d.get("fromModuleId") == velha_id:
                    d["fromModuleId"] = fica["id"]
                if d.get("toModuleId") == velha_id:
                    d["toModuleId"] = fica["id"]

            # temas também
            for t in estado.get("learningTopics", []):
                if t.get("moduleId") == velha_id:
                    t["moduleId"] = fica["id"]

            acoes.append(
                f'parte "{velha.get("name")}" juntada em "{fica.get("name")}" '
                f"({quantos} vínculo(s) movido(s), nada se perdeu)"
            )

    if remover:
        estado["modules"] = [m for m in estado.get("modules", []) if m.get("id") not in remover]

    return acoes


def remover_ligacoes_repetidas(estado: dict) -> list[str]:
    """Mesmo par A↔B: mantém a primeira, remove as outras."""
    vistos: dict[tuple, str] = {}
    manter: list[dict] = []
    acoes = []

    nomes = {m.get("id"): m.get("name") for m in estado.get("modules", [])}

    for c in estado.get("connections", []):
        a, b = c.get("fromModuleId"), c.get("toModuleId")
        chave = tuple(sorted([a or "", b or ""]))
        if chave in vistos:
            acoes.append(
                f'ligação repetida removida: {nomes.get(a, a)} ↔ {nomes.get(b, b)}'
            )
        else:
            vistos[chave] = c.get("id", "")
            manter.append(c)

    estado["connections"] = manter
    return acoes


def remover_delegacoes_repetidas(estado: dict) -> list[str]:
    """
    Mesma delegacao (mesma origem, mesmo destino, mesmo tipo): mantem uma.

    FALTAVA: o tipo estava na lista TIPOS_CORRIGIVEIS mas a funcao nunca foi
    escrita. O diagnostico achava "delegacao repetida" e o botao de consertar
    respondia "nada aqui para eu consertar" — promessa de um conserto que nao
    existia.

    O tipo entra na chave porque a mesma dupla pode delegar coisas diferentes
    (diario e revisao sao duas delegacoes legitimas).
    """
    vistos: dict[tuple, str] = {}
    manter: list[dict] = []
    acoes = []

    nomes = {m.get("id"): m.get("name") for m in estado.get("modules", [])}

    for d in estado.get("delegations", []):
        origem = d.get("fromModuleId") or ""
        destino = d.get("toModuleId") or ""
        tipo = normalizar(d.get("type") or "")
        chave = (origem, destino, tipo)

        if chave in vistos:
            acoes.append(
                f"delegacao repetida removida: "
                f"{nomes.get(origem, origem)} -> {nomes.get(destino, destino)}"
            )
        else:
            vistos[chave] = d.get("id", "")
            manter.append(d)

    estado["delegations"] = manter
    return acoes


def remover_orfas(estado: dict) -> list[str]:
    """Ligações e delegações apontando para parte inexistente."""
    ids = {m.get("id") for m in estado.get("modules", [])}
    acoes = []

    antes = len(estado.get("connections", []))
    estado["connections"] = [
        c
        for c in estado.get("connections", [])
        if c.get("fromModuleId") in ids and c.get("toModuleId") in ids
    ]
    if antes != len(estado["connections"]):
        acoes.append(f"{antes - len(estado['connections'])} ligação(ões) órfã(s) removida(s)")

    antes = len(estado.get("delegations", []))
    estado["delegations"] = [
        d
        for d in estado.get("delegations", [])
        if d.get("fromModuleId") in ids and d.get("toModuleId") in ids
    ]
    if antes != len(estado["delegations"]):
        acoes.append(f"{antes - len(estado['delegations'])} delegação(ões) órfã(s) removida(s)")

    return acoes


def juntar_temas(estado: dict) -> list[str]:
    """Tema repetido na mesma parte: mantém o de maior progresso, soma sessões."""
    grupos: dict[tuple, list[dict]] = {}
    for t in estado.get("learningTopics", []):
        chave = (t.get("moduleId"), normalizar(t.get("title", "")))
        if chave[1]:
            grupos.setdefault(chave, []).append(t)

    acoes = []
    remover: set[str] = set()
    nomes = {m.get("id"): m.get("name") for m in estado.get("modules", [])}

    for chave, lista in grupos.items():
        if len(lista) < 2:
            continue

        ordenada = sorted(lista, key=lambda t: -int(t.get("progress") or 0))
        fica = ordenada[0]
        saem = ordenada[1:]

        sessoes = sum(int(t.get("sessions") or 0) for t in lista)
        datas = [t.get("lastStudiedAt") for t in lista if t.get("lastStudiedAt")]
        progresso = max(int(t.get("progress") or 0) for t in lista)

        fica["sessions"] = sessoes
        fica["progress"] = progresso
        if datas:
            fica["lastStudiedAt"] = max(datas)

        for t in saem:
            if t.get("id"):
                remover.add(t["id"])

        acoes.append(
            f'tema "{chave[1]}" em {nomes.get(chave[0], chave[0])}: '
            f"{len(lista)} juntados em 1 ({sessoes} sessões somadas, {progresso}% de progresso)"
        )

    if remover:
        estado["learningTopics"] = [
            t for t in estado.get("learningTopics", []) if t.get("id") not in remover
        ]

    return acoes


def remover_sugestoes_duplicadas(estado: dict) -> list[str]:
    """Sugestão pendente repetida: mantém uma, recusa as outras."""
    vistos: dict[tuple, dict] = {}
    acoes = []
    descartar: set[str] = set()

    for s in estado.get("suggestions", []):
        if s.get("status") != "pendente":
            continue
        chave = (s.get("type"), normalizar(s.get("title", "")))
        if chave in vistos:
            if s.get("id"):
                descartar.add(s["id"])
            acoes.append(f'sugestão repetida recusada: "{s.get("title")}"')
        else:
            vistos[chave] = s

    for s in estado.get("suggestions", []):
        if s.get("id") in descartar:
            s["status"] = "recusada"

    return acoes


# ---------------------------------------------------------------------------
# principal
# ---------------------------------------------------------------------------


def planejar(estado: dict) -> list[str]:
    """Roda tudo numa cópia e devolve a lista do que faria."""
    copia = json.loads(json.dumps(estado))
    acoes = []
    acoes += juntar_partes(copia)
    acoes += remover_ligacoes_repetidas(copia)
    acoes += remover_delegacoes_repetidas(copia)
    acoes += remover_orfas(copia)
    acoes += juntar_temas(copia)
    acoes += remover_sugestoes_duplicadas(copia)
    return acoes


def resumo(estado: dict) -> str:
    return (
        f"{len(estado.get('modules', []))} partes · "
        f"{len(estado.get('connections', []))} ligações · "
        f"{len(estado.get('delegations', []))} delegações · "
        f"{len(estado.get('learningTopics', []))} temas · "
        f"{len(estado.get('suggestions', []))} sugestões"
    )


def aplicar_correcoes() -> dict:
    """
    Versao para o app: faz backup, corrige e grava. Devolve dict com o antes,
    o depois e a lista do que foi feito. Nao pergunta nada — quem chama ja
    confirmou na tela.
    """
    try:
        registro_id, estado, _ = ler_registro()
    except RuntimeError as e:
        return {"erro": str(e)}

    antes = resumo(estado)
    acoes = planejar(estado)

    if not acoes:
        return {"ok": True, "nada_a_fazer": True, "antes": antes, "depois": antes, "acoes": []}

    caminho = backup(estado)

    feito = []
    feito += juntar_partes(estado)
    feito += remover_ligacoes_repetidas(estado)
    feito += remover_delegacoes_repetidas(estado)
    feito += remover_orfas(estado)
    feito += juntar_temas(estado)
    feito += remover_sugestoes_duplicadas(estado)

    try:
        gravar(registro_id, estado)
    except RuntimeError as e:
        return {"erro": str(e), "backup": caminho}

    return {
        "ok": True,
        "antes": antes,
        "depois": resumo(estado),
        "acoes": feito,
        "quantidade": len(feito),
        "backup": caminho,
    }


def listar_backups() -> dict:
    """Os backups gravados, para o app poder mostrar e restaurar."""
    if not os.path.isdir(PASTA_BACKUP):
        return {"quantidade": 0, "backups": [], "pasta": PASTA_BACKUP}

    itens = []
    for nome in sorted(os.listdir(PASTA_BACKUP), reverse=True):
        if not nome.endswith(".json"):
            continue
        caminho = os.path.join(PASTA_BACKUP, nome)
        try:
            itens.append(
                {
                    "nome": nome,
                    "caminho": caminho,
                    "bytes": os.path.getsize(caminho),
                    "criado_em": time.strftime(
                        "%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(caminho))
                    ),
                }
            )
        except OSError:
            continue

    return {"quantidade": len(itens), "backups": itens, "pasta": PASTA_BACKUP}


def restaurar_backup(nome: str) -> dict:
    """Volta o cerebro ao estado de um backup. Grava um backup do atual antes."""
    if not nome or os.sep in nome or ".." in nome:
        return {"erro": "nome de backup inválido"}

    caminho = os.path.join(PASTA_BACKUP, nome)
    if not os.path.exists(caminho):
        return {"erro": f"backup não encontrado: {nome}"}

    try:
        with open(caminho, encoding="utf-8") as f:
            estado = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        return {"erro": f"não consegui ler o backup: {e}"}

    if not isinstance(estado.get("modules"), list):
        return {"erro": "esse arquivo não parece um cérebro"}

    try:
        registro_id, atual, _ = ler_registro()
    except RuntimeError as e:
        return {"erro": str(e)}

    # backup do que está valendo agora, para poder desfazer a restauração
    antes_de_restaurar = backup(atual)
    antes = resumo(atual)

    try:
        gravar(registro_id, estado)
    except RuntimeError as e:
        return {"erro": str(e), "backup": antes_de_restaurar}

    return {
        "ok": True,
        "antes": antes,
        "depois": resumo(estado),
        "backup_do_anterior": antes_de_restaurar,
    }


def remover_parte(ident: str) -> dict:
    """
    Remove UMA parte do cérebro, com tudo que dependia dela.

    Existe porque a tela dizia "é na aba Sugestões ou no mapa" e não havia
    nem sugestão nem botão de remover parte no mapa — o usuário ficava sem
    caminho para decidir sobre uma parte que o motor criou.

    Faz backup antes. Diz o que sai junto (ligações, delegações, temas).
    """
    ident = (ident or "").strip()
    if not ident:
        return {"erro": "informe a parte (id ou nome)"}

    try:
        registro_id, estado, _ = ler_registro()
    except RuntimeError as e:
        return {"erro": str(e)}

    module = None
    for m in estado.get("modules", []):
        if m.get("id") == ident or normalizar(m.get("name", "")) == normalizar(ident):
            module = m
            break

    if not module:
        return {"erro": f"parte não encontrada: {ident}"}

    mid = module.get("id")
    nome = module.get("name", "")

    ligacoes = [
        c
        for c in estado.get("connections", [])
        if c.get("fromModuleId") == mid or c.get("toModuleId") == mid
    ]
    delegacoes = [
        d
        for d in estado.get("delegations", [])
        if d.get("fromModuleId") == mid or d.get("toModuleId") == mid
    ]
    temas = [t for t in estado.get("learningTopics", []) if t.get("moduleId") == mid]

    caminho = backup(estado)

    ids_lig = {c.get("id") for c in ligacoes}
    ids_del = {d.get("id") for d in delegacoes}
    ids_tem = {t.get("id") for t in temas}

    estado["modules"] = [m for m in estado.get("modules", []) if m.get("id") != mid]
    estado["connections"] = [
        c for c in estado.get("connections", []) if c.get("id") not in ids_lig
    ]
    estado["delegations"] = [
        d for d in estado.get("delegations", []) if d.get("id") not in ids_del
    ]
    estado["learningTopics"] = [
        t for t in estado.get("learningTopics", []) if t.get("id") not in ids_tem
    ]

    try:
        gravar(registro_id, estado)
    except RuntimeError as e:
        return {"erro": str(e), "backup": caminho}

    return {
        "ok": True,
        "removida": nome,
        "ligacoes_removidas": len(ligacoes),
        "delegacoes_removidas": len(delegacoes),
        "temas_removidos": len(temas),
        "depois": resumo(estado),
        "backup": caminho,
    }


def main() -> None:
    aplicar = "--aplicar" in sys.argv

    try:
        registro_id, estado, _ = ler_registro()
    except RuntimeError as e:
        print(f"ERRO: {e}")
        sys.exit(1)

    print("ANTES:  " + resumo(estado))
    print()

    acoes = planejar(estado)

    if not acoes:
        print("Nada a corrigir. O cérebro está limpo.")
        return

    print(f"{len(acoes)} correção(ões) no plano:\n")
    for a in acoes:
        print(f"  - {a}")

    if not aplicar:
        print()
        print("Nada foi alterado. Para aplicar de verdade:")
        print("    python3 corrigir.py --aplicar")
        return

    # confirmação
    print()
    print("Isto vai ALTERAR o seu cérebro. Um backup é gravado antes.")
    resposta = input('Digite SIM (maiúsculo) para continuar: ').strip()
    if resposta != "SIM":
        print("Cancelado. Nada foi alterado.")
        return

    caminho = backup(estado)
    print(f"\nbackup gravado em: {caminho}")

    # aplica de verdade
    feito = []
    feito += juntar_partes(estado)
    feito += remover_ligacoes_repetidas(estado)
    feito += remover_delegacoes_repetidas(estado)
    feito += remover_orfas(estado)
    feito += juntar_temas(estado)
    feito += remover_sugestoes_duplicadas(estado)

    try:
        gravar(registro_id, estado)
    except RuntimeError as e:
        print(f"ERRO ao gravar: {e}")
        print(f"O backup está em {caminho} — nada se perdeu.")
        sys.exit(1)

    print(f"\n{len(feito)} correção(ões) aplicada(s).")
    print("DEPOIS: " + resumo(estado))
    print()
    print("Abra o app (⌘Q e abrir de novo) para ver o resultado.")
    print(f"Se algo deu errado, o backup está em {caminho}")


if __name__ == "__main__":
    main()
