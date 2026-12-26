#!/usr/bin/env python3
"""
externo.py — o nivel 3: consultar uma IA de fora quando a base local nao cobre.

REGRA CENTRAL: isto fica DESLIGADO ate voce ligar. Nada sai da maquina sem
voce ter dito "pode".

O QUE ACONTECE QUANDO ESTA LIGADO:
  pergunta -> busca na base local -> achou?  responde local, de graca, offline
                                  -> nao achou? manda a pergunta para fora

O QUE SAI DA MAQUINA: o texto da pergunta, e so ele. Nao sai arquivo, nao sai
nome de pasta, nao sai seu cerebro. Mas sai a pergunta — e por isso que so
acontece com a chave ligada.

CUSTO: cada consulta gasta credito no provedor. O script conta quantas fez,
para voce ver no que deu.

ONDE FICA A CHAVE: ~/.maestral/chaves.env, permissao 600, fora do repositorio.
Nunca no codigo, nunca no chat, nunca no log.

PROVEDORES: claude (anthropic), openai, gemini (google).
"""

import json
import os
import time
import urllib.error
import urllib.request

PASTA = os.path.expanduser("~/.maestral")
ARQ_CONFIG = os.path.join(PASTA, "externo.json")
ARQ_CHAVES = os.path.join(PASTA, "chaves.env")
ARQ_CONTA = os.path.join(PASTA, "externo-uso.json")

PADRAO = {
    "ativo": False,
    "provedor": "claude",
    "modelo": "",
    "max_tokens": 900,
    # teto de consultas por dia: impede um laco gastar credito sem parar
    "limite_dia": 50,
}

# modelo padrao de cada provedor, e o endereco
PROVEDORES = {
    "claude": {
        "url": "https://api.anthropic.com/v1/messages",
        "modelo": "claude-sonnet-4-5",
        "chave": "ANTHROPIC_API_KEY",
    },
    "openai": {
        "url": "https://api.openai.com/v1/chat/completions",
        "modelo": "gpt-4o-mini",
        "chave": "OPENAI_API_KEY",
    },
    "gemini": {
        "url": "https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent",
        "modelo": "gemini-2.0-flash",
        "chave": "GEMINI_API_KEY",
    },
}


# --------------------------------------------------------------------------

def _ler_config() -> dict:
    cfg = dict(PADRAO)
    if os.path.exists(ARQ_CONFIG):
        try:
            with open(ARQ_CONFIG, encoding="utf-8") as f:
                cfg.update(json.load(f))
        except Exception:
            pass
    return cfg


def _gravar_config(cfg: dict) -> None:
    os.makedirs(PASTA, exist_ok=True)
    with open(ARQ_CONFIG, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    os.chmod(ARQ_CONFIG, 0o600)


def configurar(ativo: bool | None = None, provedor: str | None = None,
               modelo: str | None = None, limite_dia: int | None = None) -> dict:
    cfg = _ler_config()
    if ativo is not None:
        cfg["ativo"] = bool(ativo)
    if provedor:
        if provedor not in PROVEDORES:
            return {"erro": f"provedor desconhecido: {provedor}. Use: {', '.join(PROVEDORES)}"}
        cfg["provedor"] = provedor
    if modelo is not None:
        cfg["modelo"] = modelo
    if limite_dia is not None:
        cfg["limite_dia"] = max(0, int(limite_dia))
    _gravar_config(cfg)
    return estado()


def _chave(provedor: str) -> str | None:
    """
    Le a chave do arquivo de chaves. Nunca imprime, nunca devolve em resposta
    de API — so o valor para montar o cabecalho.
    """
    nome = PROVEDORES[provedor]["chave"]
    # 1. arquivo de chaves (o normal)
    if os.path.exists(ARQ_CHAVES):
        try:
            with open(ARQ_CHAVES, encoding="utf-8") as f:
                for linha in f:
                    linha = linha.strip()
                    if linha.startswith(nome + "="):
                        v = linha.split("=", 1)[1].strip().strip('"').strip("'")
                        if v:
                            return v
        except Exception:
            pass
    # 2. variavel de ambiente (util em teste)
    return os.environ.get(nome) or None


def _uso_hoje() -> int:
    try:
        with open(ARQ_CONTA, encoding="utf-8") as f:
            d = json.load(f)
    except Exception:
        return 0
    if d.get("dia") != time.strftime("%Y-%m-%d"):
        return 0
    return int(d.get("consultas", 0))


def _contar() -> None:
    hoje = time.strftime("%Y-%m-%d")
    try:
        with open(ARQ_CONTA, encoding="utf-8") as f:
            d = json.load(f)
    except Exception:
        d = {}
    if d.get("dia") != hoje:
        d = {"dia": hoje, "consultas": 0}
    d["consultas"] = int(d.get("consultas", 0)) + 1
    try:
        with open(ARQ_CONTA, "w", encoding="utf-8") as f:
            json.dump(d, f)
        os.chmod(ARQ_CONTA, 0o600)
    except Exception:
        pass


def estado() -> dict:
    """Mostra a configuracao SEM revelar a chave."""
    cfg = _ler_config()
    prov = cfg["provedor"]
    tem_chave = bool(_chave(prov)) if prov in PROVEDORES else False
    return {
        "ativo": cfg["ativo"],
        "provedor": prov,
        "modelo": cfg["modelo"] or PROVEDORES.get(prov, {}).get("modelo", ""),
        "chave_configurada": tem_chave,
        "consultas_hoje": _uso_hoje(),
        "limite_dia": cfg["limite_dia"],
        "aviso": (
            "ligado: perguntas fora da base local saem da maquina e gastam credito"
            if cfg["ativo"] else
            "desligado: nada sai da maquina"
        ),
    }


# --------------------------------------------------------------------------

def _chamar_claude(chave: str, modelo: str, pergunta: str, max_tokens: int) -> dict:
    corpo = json.dumps({
        "model": modelo,
        "max_tokens": max_tokens,
        "messages": [{"role": "user", "content": pergunta}],
    }).encode()
    req = urllib.request.Request(
        PROVEDORES["claude"]["url"],
        data=corpo,
        headers={
            "Content-Type": "application/json",
            "x-api-key": chave,
            "anthropic-version": "2023-06-01",
        },
    )
    with urllib.request.urlopen(req, timeout=90) as r:
        d = json.loads(r.read().decode())
    partes = [b.get("text", "") for b in d.get("content", []) if b.get("type") == "text"]
    return {"texto": "\n".join(partes).strip(), "modelo": d.get("model", modelo)}


def _chamar_openai(chave: str, modelo: str, pergunta: str, max_tokens: int) -> dict:
    corpo = json.dumps({
        "model": modelo,
        "max_tokens": max_tokens,
        "messages": [{"role": "user", "content": pergunta}],
    }).encode()
    req = urllib.request.Request(
        PROVEDORES["openai"]["url"],
        data=corpo,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {chave}"},
    )
    with urllib.request.urlopen(req, timeout=90) as r:
        d = json.loads(r.read().decode())
    return {
        "texto": (d["choices"][0]["message"]["content"] or "").strip(),
        "modelo": d.get("model", modelo),
    }


def _chamar_gemini(chave: str, modelo: str, pergunta: str, max_tokens: int) -> dict:
    url = PROVEDORES["gemini"]["url"].format(modelo=modelo) + f"?key={chave}"
    corpo = json.dumps({
        "contents": [{"parts": [{"text": pergunta}]}],
        "generationConfig": {"maxOutputTokens": max_tokens},
    }).encode()
    req = urllib.request.Request(
        url, data=corpo, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=90) as r:
        d = json.loads(r.read().decode())
    try:
        texto = d["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError):
        texto = ""
    return {"texto": texto.strip(), "modelo": modelo}


CHAMADORES = {
    "claude": _chamar_claude,
    "openai": _chamar_openai,
    "gemini": _chamar_gemini,
}


def perguntar(pergunta: str) -> dict:
    """
    Manda a pergunta para fora. So funciona com o nivel 3 ligado.

    Devolve sempre um dict. Nunca levanta excecao: o agente tem que continuar
    respondendo mesmo se a API cair.
    """
    cfg = _ler_config()
    prov = cfg["provedor"]

    if not cfg["ativo"]:
        return {"ok": False, "motivo": "nivel 3 desligado"}
    if prov not in PROVEDORES:
        return {"ok": False, "motivo": f"provedor invalido: {prov}"}

    usado = _uso_hoje()
    if usado >= cfg["limite_dia"]:
        return {
            "ok": False,
            "motivo": f"limite de {cfg['limite_dia']} consultas por dia atingido",
        }

    chave = _chave(prov)
    if not chave:
        return {"ok": False, "motivo": f"falta a chave {PROVEDORES[prov]['chave']}"}

    modelo = cfg["modelo"] or PROVEDORES[prov]["modelo"]

    try:
        r = CHAMADORES[prov](chave, modelo, pergunta, cfg["max_tokens"])
    except urllib.error.HTTPError as e:
        # 401 = chave errada, 429 = sem credito/limite, 529 = provedor fora
        detalhe = ""
        try:
            detalhe = e.read().decode()[:200]
        except Exception:
            pass
        return {"ok": False, "motivo": f"HTTP {e.code} do {prov}: {detalhe}"}
    except urllib.error.URLError as e:
        return {"ok": False, "motivo": f"sem conexao com {prov}: {e.reason}"}
    except Exception as e:
        return {"ok": False, "motivo": f"falha ao consultar {prov}: {type(e).__name__}"}

    if not r.get("texto"):
        return {"ok": False, "motivo": f"{prov} devolveu resposta vazia"}

    _contar()
    return {
        "ok": True,
        "texto": r["texto"],
        "provedor": prov,
        "modelo": r.get("modelo", modelo),
        # o aviso vai junto de proposito: a resposta NAO veio do material dele
        "aviso": f"resposta de {prov} (fora da sua base local)",
    }


if __name__ == "__main__":
    import sys

    if "--estado" in sys.argv:
        print(json.dumps(estado(), ensure_ascii=False, indent=2))
    elif "--ligar" in sys.argv:
        i = sys.argv.index("--ligar")
        prov = sys.argv[i + 1] if len(sys.argv) > i + 1 else None
        print(json.dumps(configurar(ativo=True, provedor=prov), ensure_ascii=False, indent=2))
    elif "--desligar" in sys.argv:
        print(json.dumps(configurar(ativo=False), ensure_ascii=False, indent=2))
    elif "--perguntar" in sys.argv:
        i = sys.argv.index("--perguntar")
        p = sys.argv[i + 1] if len(sys.argv) > i + 1 else ""
        print(json.dumps(perguntar(p), ensure_ascii=False, indent=2))
    else:
        print(__doc__)
