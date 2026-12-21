#!/usr/bin/env python3
"""
propostas.py — a fila de propostas de remoção.

REGRA DO PROJETO: o modelo nunca move nada. Ele PROPÕE; a proposta fica
numa fila; o usuário aprova ou recusa; só a aprovação move o arquivo.

Por que existe esta fila: o llama3.1:8b inventa com confiança. Se ele
tivesse acesso direto à quarentena, um "posso apagar isso?" viraria um
arquivo movido. A fila põe uma pessoa entre a sugestão e o disco.

Estrutura em ~/.maestral/propostas/:
  P-0001.json        uma proposta pendente
  P-0001.aprovada.json   já executada
  P-0001.recusada.json   recusada pelo usuário

Uso:
  python3 propostas.py listar
  python3 propostas.py nova --caminho <x> --motivo "..." --risco baixo
  python3 propostas.py aprovar <id>
  python3 propostas.py recusar <id>
  python3 propostas.py pendentes
"""

import argparse
import json
import os
import sys
import time

import quarentena

RAIZ = os.path.expanduser("~/.maestral/propostas")

# risco: baixo (arquivo claramente descartável), medio (parece descartável,
# mas confira), alto (documento de trabalho — NÃO recomendado remover).
RISCOS = ("baixo", "medio", "alto")


# ---------------------------------------------------------------------------
# utilidades
# ---------------------------------------------------------------------------


def _agora() -> float:
    return time.time()


def _data(ts: float) -> str:
    return time.strftime("%Y-%m-%d %H:%M", time.localtime(ts))


def _garantir_pasta() -> None:
    os.makedirs(RAIZ, exist_ok=True)


def _caminho(ident: str, sufixo: str = "") -> str:
    return os.path.join(RAIZ, f"{ident}{sufixo}.json")


def _proximo_id() -> str:
    _garantir_pasta()
    maior = 0
    for nome in os.listdir(RAIZ):
        if nome.startswith("P-"):
            try:
                numero = int(nome[2:6])
            except ValueError:
                continue
            maior = max(maior, numero)
    return f"P-{maior + 1:04d}"


def _ler(ident: str, sufixo: str = "") -> dict | None:
    caminho = _caminho(ident, sufixo)
    if not os.path.exists(caminho):
        return None
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return None


def _ler_qualquer(ident: str) -> dict | None:
    """Procura a proposta em qualquer estado (pendente, aprovada, recusada)."""
    for sufixo in ("", ".aprovada", ".recusada", ".expirada"):
        achada = _ler(ident, sufixo)
        if achada:
            return achada
    return None


def _todas() -> list[dict]:
    """Todas as propostas, pendentes primeiro."""
    _garantir_pasta()
    itens = []
    for nome in sorted(os.listdir(RAIZ)):
        if not nome.endswith(".json"):
            continue
        try:
            with open(os.path.join(RAIZ, nome), encoding="utf-8") as f:
                itens.append(json.load(f))
        except (OSError, json.JSONDecodeError):
            continue
    itens.sort(key=lambda p: (p.get("status") != "pendente", -p.get("criada_ts", 0)))
    return itens


def _gravar(proposta: dict, sufixo: str = "") -> None:
    _garantir_pasta()
    with open(_caminho(proposta["id"], sufixo), "w", encoding="utf-8") as f:
        json.dump(proposta, f, ensure_ascii=False, indent=2)


# ---------------------------------------------------------------------------
# operações
# ---------------------------------------------------------------------------


def nova(caminho: str, motivo: str = "", risco: str = "medio") -> dict:
    """
    Registra uma proposta. NÃO move nada.
    Só a aprovação move.
    """
    if not caminho:
        return {"erro": "caminho vazio"}

    alvo = os.path.abspath(os.path.expanduser(caminho))
    if not os.path.exists(alvo):
        return {"erro": f"não existe: {alvo}"}

    # recusas de segurança: mesma lista da quarentena
    proibida = quarentena._dentro_de_proibida(alvo)
    if proibida:
        return {"erro": f"'{alvo}' está em pasta protegida ({proibida}); não proponho mexer."}

    if os.path.realpath(alvo).startswith(os.path.realpath(quarentena.RAIZ) + os.sep):
        return {"erro": "esse arquivo já está na quarentena."}

    # não duplica proposta pendente para o mesmo caminho
    for p in _todas():
        if p.get("status") == "pendente" and p.get("caminho") == alvo:
            return {
                "ok": True,
                "id": p["id"],
                "repetida": True,
                "mensagem": f"já existe a proposta {p['id']} para esse arquivo.",
            }

    if risco not in RISCOS:
        risco = "medio"

    eh_pasta = os.path.isdir(alvo)
    try:
        if eh_pasta:
            bytes_ = 0
            for raiz, _, arquivos in os.walk(alvo):
                for a in arquivos:
                    try:
                        bytes_ += os.path.getsize(os.path.join(raiz, a))
                    except OSError:
                        pass
        else:
            bytes_ = os.path.getsize(alvo)
        modificado = time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(alvo)))
    except OSError as e:
        return {"erro": f"não consegui ler o arquivo: {e}"}

    agora = _agora()
    proposta = {
        "id": _proximo_id(),
        "caminho": alvo,
        "nome": os.path.basename(alvo),
        "pasta": eh_pasta,
        "bytes": bytes_,
        "tamanho_legivel": quarentena._tamanho_legivel(bytes_),
        "modificado_em": modificado,
        "motivo": motivo or "(não informado)",
        "risco": risco,
        "criada_em": _data(agora),
        "criada_ts": agora,
        "status": "pendente",
        "resultado": None,
    }
    _gravar(proposta)
    return {
        "ok": True,
        "id": proposta["id"],
        "nome": proposta["nome"],
        "tamanho_legivel": proposta["tamanho_legivel"],
        "risco": risco,
        "mensagem": "proposta registrada. Nada foi movido — espere a aprovação.",
    }


def aprovar(ident: str, dias: int = quarentena.DIAS_PADRAO) -> dict:
    """
    Executa a proposta: move o arquivo para a quarentena.
    Revalida tudo — o arquivo pode ter mudado desde a proposta.
    """
    ident = (ident or "").strip().upper()
    proposta = _ler(ident)
    if not proposta:
        antiga = _ler_qualquer(ident)
        if antiga:
            return {"erro": f"a proposta {ident} já está '{antiga.get('status')}'."}
        return {"erro": f"proposta não encontrada: {ident}"}
    if proposta.get("status") != "pendente":
        return {"erro": f"a proposta {ident} já está '{proposta.get('status')}'."}

    alvo = proposta["caminho"]
    if not os.path.exists(alvo):
        proposta["status"] = "expirada"
        proposta["resultado"] = {"erro": "o arquivo não existe mais"}
        _gravar(proposta, ".expirada")
        return {"erro": "o arquivo não existe mais; a proposta foi fechada."}

    # risco alto não move: exige confirmação explícita em outra via
    if proposta.get("risco") == "alto":
        return {
            "erro": "proposta marcada como risco ALTO. Ela não é executada pela via normal. "
            "Reveja se o arquivo deve mesmo sair."
        }

    resultado = quarentena.mover(alvo, proposta.get("motivo", ""), dias)
    if "erro" in resultado:
        return resultado

    proposta["status"] = "aprovada"
    proposta["resultado"] = resultado
    proposta["executada_em"] = _data(_agora())
    _gravar(proposta, ".aprovada")
    os.remove(_caminho(ident))

    return {
        "ok": True,
        "id": ident,
        "quarentena": resultado.get("id"),
        "de": resultado.get("de"),
        "para": resultado.get("para"),
        "tamanho_legivel": resultado.get("tamanho_legivel"),
        "expira_em": resultado.get("expira_em"),
        "mensagem": "movido para a quarentena. Dá para restaurar.",
    }


def recusar(ident: str, motivo: str = "") -> dict:
    """Fecha a proposta sem tocar no arquivo."""
    ident = (ident or "").strip().upper()
    proposta = _ler(ident)
    if not proposta:
        antiga = _ler_qualquer(ident)
        if antiga:
            return {"erro": f"a proposta {ident} já está '{antiga.get('status')}'."}
        return {"erro": f"proposta não encontrada: {ident}"}
    if proposta.get("status") != "pendente":
        return {"erro": f"a proposta {ident} já está '{proposta.get('status')}'."}

    proposta["status"] = "recusada"
    proposta["recusada_em"] = _data(_agora())
    proposta["motivo_recusa"] = motivo or ""
    _gravar(proposta, ".recusada")
    os.remove(_caminho(ident))
    return {"ok": True, "id": ident, "mensagem": "proposta recusada. Nada foi tocado."}


def pendentes() -> dict:
    """Só o que espera decisão."""
    lista = []
    for p in _todas():
        if p.get("status") != "pendente":
            continue
        lista.append(
            {
                "id": p.get("id"),
                "nome": p.get("nome"),
                "caminho": p.get("caminho"),
                "tamanho_legivel": p.get("tamanho_legivel"),
                "motivo": p.get("motivo"),
                "risco": p.get("risco"),
                "criada_em": p.get("criada_em"),
            }
        )
    return {"quantidade": len(lista), "propostas": lista}


def listar() -> dict:
    """Tudo, com o histórico."""
    return {"quantidade": len(_todas()), "propostas": _todas()}


# ---------------------------------------------------------------------------
# linha de comando
# ---------------------------------------------------------------------------


def main():
    p = argparse.ArgumentParser(description="Fila de propostas do maestral")
    sub = p.add_subparsers(dest="cmd")

    sub.add_parser("listar", help="todas as propostas")
    sub.add_parser("pendentes", help="só o que espera decisão")

    n = sub.add_parser("nova", help="registra uma proposta (não move nada)")
    n.add_argument("caminho")
    n.add_argument("--motivo", default="")
    n.add_argument("--risco", default="medio", choices=RISCOS)

    a = sub.add_parser("aprovar", help="executa: move para a quarentena")
    a.add_argument("id")

    r = sub.add_parser("recusar", help="fecha sem tocar no arquivo")
    r.add_argument("id")
    r.add_argument("--motivo", default="")

    args = p.parse_args()

    if args.cmd == "nova":
        saida = nova(args.caminho, args.motivo, args.risco)
    elif args.cmd == "aprovar":
        saida = aprovar(args.id)
    elif args.cmd == "recusar":
        saida = recusar(args.id, args.motivo)
    elif args.cmd == "pendentes":
        saida = pendentes()
    elif args.cmd == "listar":
        saida = listar()
    else:
        p.print_help()
        sys.exit(1)

    print(json.dumps(saida, ensure_ascii=False, indent=2))
    if "erro" in saida:
        sys.exit(1)


if __name__ == "__main__":
    main()
