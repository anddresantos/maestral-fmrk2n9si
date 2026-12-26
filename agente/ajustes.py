#!/usr/bin/env python3
"""
ajustes.py — as escolhas do maestral, controladas pela tela do app.

POR QUE EXISTE: cada ajuste era um script para o usuario rodar no Terminal
(configurar-intervalo-commit.sh, configurar-externo.sh). Ele pediu, com razao,
para escolher isso dentro do app. Aqui ficam as leituras e as escritas, e a
tela so chama as rotas.

O QUE CONTROLAAQUI:
  • de quanto em quanto tempo o commit automatico roda
  • qual IA externa usar (nivel 3) e se esta ligada
  • o limite de "arquivo grande" da varredura

O QUE NAO FICA AQUI: a chave de API nunca passa por esta rota. Ela entra por
formulario e vai direto para ~/.maestral/chaves.env (600). A tela so mostra
"configurada" ou "falta".
"""

import json
import os
import plistlib
import subprocess
import time

PASTA = os.path.expanduser("~/.maestral")
PLIST_COMMIT = os.path.expanduser("~/Library/LaunchAgents/br.com.maestral.commit.plist")
SCRIPT_COMMIT = os.path.expanduser("~/Downloads/1-agente/commit-automatico.sh")
LABEL_COMMIT = "br.com.maestral.commit"

INTERVALOS = {
    "1h": 3600,
    "2h": 7200,
    "4h": 14400,
    "6h": 21600,
    "12h": 43200,
}


def _rodar(cmd: list[str]) -> tuple[bool, str]:
    """Roda um comando e devolve (deu certo, saida). Nunca levanta."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        saida = (r.stdout or "") + (r.stderr or "")
        return r.returncode == 0, saida.strip()
    except FileNotFoundError:
        return False, "comando nao existe nesta maquina"
    except subprocess.TimeoutExpired:
        return False, "o comando demorou demais"
    except Exception as e:
        return False, f"{type(e).__name__}: {e}"


# --------------------------------------------------------------------------
# commit automatico
# --------------------------------------------------------------------------

def commit_estado() -> dict:
    """Como o commit automatico esta configurado agora."""
    d = {"instalado": False, "intervalo": None, "descricao": "nao instalado"}

    if not os.path.exists(PLIST_COMMIT):
        return d

    d["instalado"] = True
    try:
        with open(PLIST_COMMIT, "rb") as f:
            cfg = plistlib.load(f)
    except Exception as e:
        d["descricao"] = f"plist ilegivel: {type(e).__name__}"
        return d

    if "StartInterval" in cfg:
        seg = int(cfg["StartInterval"])
        for nome, valor in INTERVALOS.items():
            if valor == seg:
                d["intervalo"] = nome
                break
        else:
            d["intervalo"] = f"{seg}s"
        d["descricao"] = f"a cada {seg // 3600} hora(s)" if seg >= 3600 else f"a cada {seg}s"
    elif "StartCalendarInterval" in cfg:
        c = cfg["StartCalendarInterval"]
        d["intervalo"] = "diario"
        d["descricao"] = f"uma vez por dia, as {c.get('Hour', 0):02d}:{c.get('Minute', 0):02d}"
    else:
        d["descricao"] = "sem horario definido"

    # o servico esta carregado?
    ok, saida = _rodar(["launchctl", "list"])
    d["rodando"] = LABEL_COMMIT in saida if ok else False
    return d


def commit_definir(intervalo: str) -> dict:
    """
    Grava o intervalo no plist e recarrega o servico.

    intervalo: '1h', '2h', '4h', '6h', '12h', 'diario' ou 'desligar'.
    """
    if not os.path.exists(SCRIPT_COMMIT):
        return {"erro": f"falta o script {SCRIPT_COMMIT}. Rode instalar-commit.sh uma vez."}

    os.makedirs(os.path.dirname(PLIST_COMMIT), exist_ok=True)

    cfg = {
        "Label": LABEL_COMMIT,
        "ProgramArguments": ["/bin/bash", SCRIPT_COMMIT],
        "WorkingDirectory": os.path.dirname(SCRIPT_COMMIT),
        "EnvironmentVariables": {
            "PATH": "/Library/Frameworks/Python.framework/Versions/3.15/bin:"
                    "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin",
            "HOME": os.path.expanduser("~"),
        },
        "ProcessType": "Background",
        "LowPriorityIO": True,
        "StandardOutPath": os.path.expanduser("~/Library/Logs/maestral-commit-launchd.log"),
        "StandardErrorPath": os.path.expanduser("~/Library/Logs/maestral-commit-launchd.log"),
    }

    if intervalo == "desligar":
        _rodar(["launchctl", "bootout", f"gui/{os.getuid()}/{LABEL_COMMIT}"])
        if os.path.exists(PLIST_COMMIT):
            os.remove(PLIST_COMMIT)
        return {"ok": True, "desligado": True, "estado": commit_estado()}

    if intervalo == "diario":
        cfg["StartCalendarInterval"] = {"Hour": 23, "Minute": 50}
    elif intervalo in INTERVALOS:
        cfg["StartInterval"] = INTERVALOS[intervalo]
    else:
        return {"erro": f"intervalo invalido: {intervalo}"}

    try:
        with open(PLIST_COMMIT, "wb") as f:
            plistlib.dump(cfg, f)
        os.chmod(PLIST_COMMIT, 0o644)
    except Exception as e:
        return {"erro": f"nao consegui gravar o plist: {type(e).__name__}: {e}"}

    # confere que deu para ler de volta antes de carregar
    try:
        plistlib.load(open(PLIST_COMMIT, "rb"))
    except Exception as e:
        return {"erro": f"o plist ficou ilegivel: {e}"}

    _rodar(["launchctl", "bootout", f"gui/{os.getuid()}/{LABEL_COMMIT}"])
    ok, saida = _rodar(["launchctl", "bootstrap", f"gui/{os.getuid()}", PLIST_COMMIT])

    # Duas coisas diferentes: o PLIST foi gravado, e o SERVICO recarregou.
    # Se o launchd recusar, o arquivo continua certo — e a proxima tentativa
    # (ou o proximo login) carrega. Dizer "recusou" sem isso confunde.
    if not ok:
        return {
            "ok": False,
            "plist_gravado": True,
            "aviso": f"o horario foi salvo, mas o servico nao recarregou: {saida}",
            "estado": commit_estado(),
        }

    return {"ok": True, "plist_gravado": True, "estado": commit_estado()}


def commit_agora() -> dict:
    """Roda o commit uma vez, na hora."""
    if not os.path.exists(SCRIPT_COMMIT):
        return {"erro": "script do commit nao encontrado"}
    ok, saida = _rodar(["/bin/bash", SCRIPT_COMMIT])
    return {"ok": ok, "saida": saida or "(nada a fazer)"}


def commit_previa() -> dict:
    """Mostra o que seria commitado, sem commitar."""
    if not os.path.exists(SCRIPT_COMMIT):
        return {"erro": "script do commit nao encontrado"}
    ok, saida = _rodar(["/bin/bash", SCRIPT_COMMIT, "--so-ver"])
    return {"ok": ok, "saida": saida or "(nada novo)"}


# --------------------------------------------------------------------------
# nivel 3 (IA externa)
# --------------------------------------------------------------------------

def externo_estado() -> dict:
    try:
        import externo

        return externo.estado()
    except Exception as e:
        return {"erro": f"modulo externo indisponivel: {type(e).__name__}"}


def externo_definir(ativo: bool | None = None, provedor: str | None = None) -> dict:
    try:
        import externo

        return externo.configurar(ativo=ativo, provedor=provedor)
    except Exception as e:
        return {"erro": f"{type(e).__name__}: {e}"}


def externo_chave(chave: str, provedor: str) -> dict:
    """
    Grava a chave da API. Ela NUNCA volta pela resposta desta funcao.

    Grava em ~/.maestral/chaves.env com permissao 600, fora do repositorio.
    """
    chave = (chave or "").strip()
    if not chave:
        return {"erro": "chave vazia"}
    if len(chave) < 20:
        return {"erro": f"a chave parece curta demais ({len(chave)} caracteres)"}

    try:
        import externo as _e

        if provedor not in _e.PROVEDORES:
            return {"erro": f"provedor desconhecido: {provedor}"}
        nome_var = _e.PROVEDORES[provedor]["chave"]
    except Exception as e:
        return {"erro": f"modulo externo indisponivel: {e}"}

    os.makedirs(PASTA, exist_ok=True)
    os.chmod(PASTA, 0o700)
    arq = os.path.join(PASTA, "chaves.env")

    linhas = []
    if os.path.exists(arq):
        try:
            with open(arq, encoding="utf-8") as f:
                linhas = [l for l in f.readlines() if not l.startswith(nome_var + "=")]
        except Exception:
            linhas = []

    linhas.append(f"{nome_var}={chave}\n")

    try:
        with open(arq, "w", encoding="utf-8") as f:
            f.writelines(linhas)
        os.chmod(arq, 0o600)
    except Exception as e:
        return {"erro": f"nao consegui gravar: {type(e).__name__}: {e}"}

    return {"ok": True, "provedor": provedor, "estado": externo_estado()}


def externo_testar() -> dict:
    """Uma consulta de verdade, para saber se a chave funciona."""
    try:
        import externo

        r = externo.perguntar("responda apenas: ok")
        if r.get("ok"):
            return {"ok": True, "provedor": r.get("provedor"), "resposta": r.get("texto", "")[:80]}
        return {"ok": False, "motivo": r.get("motivo")}
    except Exception as e:
        return {"ok": False, "motivo": f"{type(e).__name__}: {e}"}


# --------------------------------------------------------------------------
# varredura
# --------------------------------------------------------------------------

ARQ_LIMITE = os.path.join(PASTA, "varredura", "limite.txt")


def varredura_estado() -> dict:
    """
    O limite atual e quando foi a ultima varredura.

    O limite ESCOLHIDO manda: ele fica em ~/.maestral/varredura/limite.txt e
    vale mesmo antes da proxima varredura rodar. Antes eu lia so o ultimo.json,
    entao clicar em "50 MB" na tela nao mudava o marcado — parecia botao morto.
    """
    limite = 300
    quando = None

    if os.path.exists(ARQ_LIMITE):
        try:
            with open(ARQ_LIMITE, encoding="utf-8") as f:
                limite = int(f.read().strip() or 300)
        except Exception:
            pass

    arq = os.path.join(PASTA, "varredura", "ultimo.json")
    if os.path.exists(arq):
        try:
            with open(arq, encoding="utf-8") as f:
                d = json.load(f)
            quando = d.get("quando")
            # se nunca escolheram, herda o que a ultima varredura usou
            if not os.path.exists(ARQ_LIMITE):
                limite = int((d.get("grandes") or {}).get("limite_mb") or 300)
        except Exception:
            pass

    return {"limite_mb": limite, "opcoes": [10, 50, 100, 300], "ultima": quando}


def varredura_definir(limite_mb: int) -> dict:
    """Grava o limite escolhido, para valer na proxima varredura."""
    try:
        limite_mb = int(limite_mb)
    except (TypeError, ValueError):
        return {"erro": "limite invalido"}

    if limite_mb < 1 or limite_mb > 100000:
        return {"erro": "o limite tem que ficar entre 1 e 100000 MB"}

    pasta = os.path.join(PASTA, "varredura")
    try:
        os.makedirs(pasta, exist_ok=True)
        with open(ARQ_LIMITE, "w", encoding="utf-8") as f:
            f.write(str(limite_mb))
    except Exception as e:
        return {"erro": f"nao consegui gravar: {type(e).__name__}: {e}"}

    return {"ok": True, "limite_mb": limite_mb, "estado": varredura_estado()}


def base_estado() -> dict:
    """Onde o material da base fica e quanto ja foi indexado."""
    try:
        import base_conhecimento

        e = base_conhecimento.estado()
        return {
            "pasta": base_conhecimento._pasta(),
            "ok": e.get("ok"),
            "total_documentos": e.get("total_documentos", 0),
            "total_trechos": e.get("total_trechos", 0),
        }
    except Exception as ex:
        return {"erro": f"{type(ex).__name__}: {ex}"}


def resumo() -> dict:
    """Tudo o que a tela de ajustes precisa, numa chamada."""
    return {
        "commit": commit_estado(),
        "externo": externo_estado(),
        "varredura": varredura_estado(),
        "base": base_estado(),
        "quando": time.strftime("%Y-%m-%d %H:%M"),
    }
