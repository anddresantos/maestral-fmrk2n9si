#!/usr/bin/env python3
"""
quarentena.py — mover arquivos para quarentena, com manifesto e restauração.

REGRA DO PROJETO: nada é apagado de vez. Todo arquivo removido vai para
~/.maestral/quarentena/, acompanhado de um manifesto que registra de onde
veio, quanto pesa, o hash, o motivo e quando expira. A partir daí ele pode
ser restaurado ao lugar original.

Esta é a etapa 3. O modelo (llama3.1:8b) NÃO recebe acesso direto a este
módulo: ele propõe, o código demonstra, o usuário confirma, e só então o
arquivo se move.

Uso pela linha de comando:
  python3 quarentena.py listar
  python3 quarentena.py mover <arquivo> --motivo "instalador já usado"
  python3 quarentena.py restaurar <id>
  python3 quarentena.py expirar
  python3 quarentena.py total
"""

import argparse
import hashlib
import json
import os
import shutil
import sys
import time

RAIZ = os.path.expanduser("~/.maestral/quarentena")
DIAS_PADRAO = 30

# Pastas que nunca entram em quarentena: mover de dentro delas seria perigoso
# demais (biblioteca do sistema, chaves, banco de dados).
PROIBIDAS = [
    os.path.expanduser("~/Library"),
    os.path.expanduser("~/.ssh"),
    os.path.expanduser("~/.aws"),
    os.path.expanduser("~/.config"),
    os.path.expanduser("~/.gnupg"),
    os.path.expanduser("~/.maestral"),
    os.path.expanduser("~/maestral-backend"),
    "/System",
    "/Library",
    "/Applications",
    "/private",
    "/usr",
    "/bin",
    "/sbin",
    "/etc",
]


class QuarentenaRecusada(Exception):
    """Operação recusada por segurança."""


# ---------------------------------------------------------------------------
# utilidades
# ---------------------------------------------------------------------------


def _agora() -> float:
    return time.time()


def _data(ts: float) -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(ts))


def _dentro_de_proibida(caminho: str) -> str | None:
    """Devolve a pasta proibida que contém o caminho, ou None."""
    real = os.path.realpath(caminho)
    for proibida in PROIBIDAS:
        p = os.path.realpath(os.path.expanduser(proibida))
        if real == p or real.startswith(p + os.sep):
            return proibida
    return None


def _hash(caminho: str) -> str:
    """SHA-256 do arquivo. Em arquivo grande lê em blocos."""
    h = hashlib.sha256()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1024 * 1024), b""):
            h.update(bloco)
    return h.hexdigest()


def _tamanho_legivel(bytes_: int) -> str:
    for unidade in ("B", "KB", "MB", "GB", "TB"):
        if bytes_ < 1024 or unidade == "TB":
            if unidade == "B":
                return f"{bytes_} B"
            return f"{bytes_:.1f} {unidade}"
        bytes_ /= 1024
    return f"{bytes_} B"


def _proximo_id(dia: str) -> tuple[str, int]:
    """Descobre o próximo número livre do dia. Devolve (dia, numero)."""
    pasta = os.path.join(RAIZ, dia)
    maior = 0
    if os.path.isdir(pasta):
        for nome in os.listdir(pasta):
            if nome.startswith("Q-"):
                try:
                    maior = max(maior, int(nome[2:6]))
                except ValueError:
                    continue
    return dia, maior + 1


# ---------------------------------------------------------------------------
# operações
# ---------------------------------------------------------------------------


def mover(caminho: str, motivo: str = "", dias: int = DIAS_PADRAO) -> dict:
    """
    Move um arquivo (ou pasta) para a quarentena e grava o manifesto.
    Nunca apaga. Devolve dict — com 'erro' quando não deu.
    """
    if not caminho:
        return {"erro": "caminho vazio"}

    alvo = os.path.abspath(os.path.expanduser(caminho))

    if not os.path.exists(alvo):
        return {"erro": f"não existe: {alvo}"}

    proibida = _dentro_de_proibida(alvo)
    if proibida:
        return {"erro": f"'{alvo}' está em pasta protegida ({proibida}); não movo de lá."}

    # mover para dentro da própria quarentena não faz sentido
    if os.path.realpath(alvo).startswith(os.path.realpath(RAIZ) + os.sep):
        return {"erro": "esse arquivo já está na quarentena."}

    dia = time.strftime("%Y-%m-%d")
    dia, numero = _proximo_id(dia)
    pasta = os.path.join(RAIZ, dia)
    os.makedirs(pasta, exist_ok=True)

    ident = f"Q-{numero:04d}"
    nome = os.path.basename(alvo)
    destino = os.path.join(pasta, f"{ident}-{nome}")

    # não sobrescreve: se já existir, acrescenta sufixo
    contador = 1
    while os.path.exists(destino):
        base, ext = os.path.splitext(nome)
        destino = os.path.join(pasta, f"{ident}-{base}-{contador}{ext}")
        contador += 1

    eh_pasta = os.path.isdir(alvo)
    tamanho = 0
    if eh_pasta:
        for raiz, _, arquivos in os.walk(alvo):
            for a in arquivos:
                try:
                    tamanho += os.path.getsize(os.path.join(raiz, a))
                except OSError:
                    pass
        digest = None  # hash de pasta inteira não ajuda a restaurar
    else:
        tamanho = os.path.getsize(alvo)
        try:
            digest = _hash(alvo)
        except OSError as e:
            return {"erro": f"não consegui ler o arquivo para o hash: {e}"}

    try:
        shutil.move(alvo, destino)
    except OSError as e:
        return {"erro": f"falha ao mover: {e}"}

    agora = _agora()
    manifesto = {
        "id": ident,
        "nome": nome,
        "pasta": eh_pasta,
        "origem": alvo,
        "destino": destino,
        "bytes": tamanho,
        "sha256": digest,
        "motivo": motivo or "(não informado)",
        "movido_em": _data(agora),
        "movido_ts": agora,
        "expira_ts": agora + dias * 86400,
        "expira_em": _data(agora + dias * 86400),
        "status": "na_quarentena",
    }

    caminho_manifesto = destino + ".manifesto.json"
    with open(caminho_manifesto, "w", encoding="utf-8") as f:
        json.dump(manifesto, f, ensure_ascii=False, indent=2)

    return {
        "ok": True,
        "id": ident,
        "de": alvo,
        "para": destino,
        "tamanho_legivel": _tamanho_legivel(tamanho),
        "expira_em": manifesto["expira_em"],
    }


def _manifestos() -> list[dict]:
    """Todos os manifestos, do mais novo para o mais antigo."""
    itens = []
    if not os.path.isdir(RAIZ):
        return itens
    for dia in sorted(os.listdir(RAIZ), reverse=True):
        pasta = os.path.join(RAIZ, dia)
        if not os.path.isdir(pasta):
            continue
        for nome in sorted(os.listdir(pasta)):
            if not nome.endswith(".manifesto.json"):
                continue
            caminho = os.path.join(pasta, nome)
            try:
                with open(caminho, encoding="utf-8") as f:
                    m = json.load(f)
            except (OSError, json.JSONDecodeError):
                continue
            # confere se o arquivo ainda está lá
            m["existe"] = os.path.exists(m.get("destino", ""))
            itens.append(m)
    return itens


def listar() -> dict:
    """O que está na quarentena hoje."""
    itens = _manifestos()
    agora = _agora()

    lista = []
    total = 0
    for m in itens:
        restam = int((m.get("expira_ts", agora) - agora) / 86400)
        total += m.get("bytes", 0)
        lista.append(
            {
                "id": m.get("id"),
                "nome": m.get("nome"),
                "origem": m.get("origem"),
                "tamanho_legivel": _tamanho_legivel(m.get("bytes", 0)),
                "motivo": m.get("motivo"),
                "movido_em": m.get("movido_em"),
                "dias_restantes": restam,
                "expirado": restam < 0,
                "status": m.get("status"),
                "existe": m.get("existe"),
            }
        )

    return {
        "quantidade": len(lista),
        "total_legivel": _tamanho_legivel(total),
        "total_bytes": total,
        "itens": lista,
        "raiz": RAIZ,
    }


def restaurar(ident: str) -> dict:
    """Devolve o arquivo ao caminho original. Não sobrescreve."""
    ident = (ident or "").strip().upper()
    if not ident.startswith("Q-"):
        ident = "Q-" + ident

    alvo = None
    for m in _manifestos():
        if m.get("id", "").upper() == ident:
            alvo = m
            break

    if not alvo:
        return {"erro": f"não achei a quarentena '{ident}'"}

    if not os.path.exists(alvo["destino"]):
        return {"erro": f"o arquivo de '{ident}' não está mais na pasta da quarentena."}

    origem = alvo["origem"]
    if os.path.exists(origem):
        return {
            "erro": f"'{origem}' já existe. Não sobrescrevo. "
            f"Mova ou renomeie o que está lá e tente de novo.",
            "conflito": True,
            "origem": origem,
        }

    pasta_origem = os.path.dirname(origem)
    try:
        os.makedirs(pasta_origem, exist_ok=True)
        shutil.move(alvo["destino"], origem)
    except OSError as e:
        return {"erro": f"falha ao restaurar: {e}"}

    # atualiza o manifesto em vez de apagar: fica o registro
    alvo["status"] = "restaurado"
    alvo["restaurado_em"] = _data(_agora())
    try:
        with open(alvo["destino"] + ".manifesto.json", "w", encoding="utf-8") as f:
            json.dump(alvo, f, ensure_ascii=False, indent=2)
    except OSError:
        pass

    return {"ok": True, "id": ident, "de_volta_em": origem}


def expirar() -> dict:
    """
    Marca como 'liberado' o que passou do prazo. NÃO apaga nada.
    Apagar de verdade é decisão do usuário, e nem existe nesta versão.
    """
    agora = _agora()
    marcados = []
    for m in _manifestos():
        if m.get("status") != "na_quarentena":
            continue
        if agora >= m.get("expira_ts", agora):
            m["status"] = "liberado"
            try:
                with open(m["destino"] + ".manifesto.json", "w", encoding="utf-8") as f:
                    json.dump(m, f, ensure_ascii=False, indent=2)
            except OSError:
                continue
            marcados.append(m.get("id"))

    return {
        "marcados": marcados,
        "quantidade": len(marcados),
        "aviso": "nada foi apagado: só sinalizei o que passou do prazo."
        if marcados
        else "nada venceu.",
    }


def total() -> dict:
    """Quanto disco a quarentena está ocupando."""
    t = listar()
    return {
        "raiz": RAIZ,
        "quantidade": t["quantidade"],
        "total_legivel": t["total_legivel"],
        "existe": os.path.isdir(RAIZ),
    }


# ---------------------------------------------------------------------------
# linha de comando
# ---------------------------------------------------------------------------


def main():
    p = argparse.ArgumentParser(description="Quarentena do maestral")
    sub = p.add_subparsers(dest="cmd")

    sub.add_parser("listar", help="o que está na quarentena")
    sub.add_parser("expirar", help="marca o que venceu (não apaga)")
    sub.add_parser("total", help="quanto ocupa")

    m = sub.add_parser("mover", help="manda um arquivo para a quarentena")
    m.add_argument("caminho")
    m.add_argument("--motivo", default="")
    m.add_argument("--dias", type=int, default=DIAS_PADRAO)

    r = sub.add_parser("restaurar", help="devolve ao lugar original")
    r.add_argument("id")

    args = p.parse_args()

    if args.cmd == "mover":
        saida = mover(args.caminho, args.motivo, args.dias)
    elif args.cmd == "listar":
        saida = listar()
    elif args.cmd == "restaurar":
        saida = restaurar(args.id)
    elif args.cmd == "expirar":
        saida = expirar()
    elif args.cmd == "total":
        saida = total()
    else:
        p.print_help()
        sys.exit(1)

    print(json.dumps(saida, ensure_ascii=False, indent=2))
    if "erro" in saida:
        sys.exit(1)


if __name__ == "__main__":
    main()
