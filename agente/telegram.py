#!/usr/bin/env python3
"""
telegram.py — conversa com o maestral pelo Telegram.

Como funciona:
  1. Fica perguntando ao Telegram se chegou mensagem nova (long polling).
  2. Quando chega, manda o texto para o agente local em 127.0.0.1:8091/perguntar.
  3. Devolve a resposta no mesmo chat.

Segurança:
  • O token fica em ~/.maestral/telegram-token (chmod 600), NUNCA no código.
  • Só responde o chat_id que estiver em ~/.maestral/telegram-chat.
    Qualquer outra pessoa que achar o bot é ignorada em silêncio.
  • Não abre porta nenhuma: é o programa que sai para buscar.
  • Não move nem apaga arquivo: só pergunta ao agente, como a tela faz.

Uso:
    python3 telegram.py             # roda conversando
    python3 telegram.py --teste     # manda um "oi" para o dono e sai
"""

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PASTA = os.path.expanduser("~/.maestral")
ARQ_TOKEN = os.path.join(PASTA, "telegram-token")
ARQ_CHAT = os.path.join(PASTA, "telegram-chat")

AGENTE = "http://127.0.0.1:8091/perguntar"
AGENTE_SAUDE = "http://127.0.0.1:8091/saude"

ESPERA_LONGA = 50        # segundos que o Telegram segura a conexão
TEMPO_AGENTE = 180       # o 8B pode levar 85s; teto generoso
LIMITE_TELEGRAM = 4000   # acima disso a mensagem é cortada pelo Telegram


def _ler(caminho: str) -> str:
    with open(caminho, encoding="utf-8") as f:
        return f.read().strip()


def _token() -> str:
    if not os.path.exists(ARQ_TOKEN):
        raise SystemExit(f"falta o token em {ARQ_TOKEN}. rode configurar-telegram.sh")
    t = _ler(ARQ_TOKEN)
    if ":" not in t:
        raise SystemExit("o token parece inválido (não tem ':')")
    return t


def _chat_permitido() -> str:
    if not os.path.exists(ARQ_CHAT):
        raise SystemExit(f"falta o chat em {ARQ_CHAT}. rode configurar-telegram.sh")
    return _ler(ARQ_CHAT)


def _api(metodo: str, dados: dict | None = None, espera: int = 30) -> dict:
    """Chama a API do Telegram. Devolve o JSON ou {'ok': False, ...}."""
    url = f"https://api.telegram.org/bot{_token()}/{metodo}"
    corpo = None
    if dados is not None:
        corpo = urllib.parse.urlencode(dados).encode()
    req = urllib.request.Request(url, data=corpo)
    try:
        with urllib.request.urlopen(req, timeout=espera) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode())
        except Exception:
            return {"ok": False, "description": f"HTTP {e.code}"}
    except (urllib.error.URLError, TimeoutError) as e:
        return {"ok": False, "description": f"rede: {e}"}


def _pedacos(texto: str, tamanho: int = LIMITE_TELEGRAM) -> list[str]:
    """Quebra texto grande em pedaços, cortando em quebra de linha quando dá."""
    if len(texto) <= tamanho:
        return [texto]
    partes, atual = [], ""
    for linha in texto.split("\n"):
        if len(atual) + len(linha) + 1 > tamanho:
            if atual:
                partes.append(atual)
            while len(linha) > tamanho:          # linha gigante sem quebra
                partes.append(linha[:tamanho])
                linha = linha[tamanho:]
            atual = linha
        else:
            atual = f"{atual}\n{linha}" if atual else linha
    if atual:
        partes.append(atual)
    return partes


def responder(chat: str, texto: str) -> None:
    for pedaco in _pedacos(texto):
        _api("sendMessage", {"chat_id": chat, "text": pedaco})


def digitar(chat: str) -> None:
    _api("sendChatAction", {"chat_id": chat, "action": "typing"}, espera=10)


def perguntar_ao_agente(pedido: str) -> str:
    """Manda o pedido ao agente local e devolve o texto para o Telegram."""
    dados = json.dumps({"pedido": pedido}).encode()
    req = urllib.request.Request(
        AGENTE, data=dados, headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=TEMPO_AGENTE) as r:
            d = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode())
        except Exception:
            d = {"erro": f"o agente respondeu HTTP {e.code}"}
    except (urllib.error.URLError, TimeoutError):
        return (
            "O agente não está respondendo agora.\n\n"
            "Na máquina, confira: launchctl list | grep agente"
        )

    if d.get("erro"):
        return f"Não deu: {d['erro']}"

    resposta = (d.get("resposta") or "").strip()
    if not resposta:
        return "O agente não devolveu texto. Tente pedir de outra forma."

    # Sem rodape de chapeu: no Telegram nome interno nao informa nada.
    return resposta


def agente_no_ar() -> bool:
    try:
        with urllib.request.urlopen(AGENTE_SAUDE, timeout=5) as r:
            return r.status == 200
    except Exception:
        return False


def rodar() -> None:
    permitido = _chat_permitido()
    print(f"ponte do Telegram no ar. só o chat {permitido} é atendido.", flush=True)

    offset = 0
    avisou_queda = False
    while True:
        r = _api(
            "getUpdates",
            {"offset": offset, "timeout": ESPERA_LONGA},
            espera=ESPERA_LONGA + 15,
        )
        if not r.get("ok"):
            # rede caiu ou token ruim: espera e tenta de novo, sem enlouquecer
            print(f"getUpdates falhou: {r.get('description')}", flush=True)
            time.sleep(10)
            continue

        for atualizacao in r.get("result", []):
            offset = atualizacao["update_id"] + 1
            msg = atualizacao.get("message") or atualizacao.get("edited_message")
            if not msg:
                continue

            chat = str((msg.get("chat") or {}).get("id", ""))
            texto = (msg.get("text") or "").strip()

            if chat != permitido:
                print(f"ignorei mensagem de chat não autorizado: {chat}", flush=True)
                continue
            if not texto:
                continue

            if texto in ("/start", "/ajuda"):
                responder(
                    chat,
                    "Aqui é o maestral.\n\n"
                    "Pergunte sobre seus arquivos, peça um diagnóstico do cérebro "
                    "ou mande organizar algo. Eu só olho e proponho — nada é "
                    "apagado sem você aprovar.",
                )
                continue

            if not agente_no_ar():
                if not avisou_queda:
                    responder(
                        chat,
                        "O agente local está fora do ar.\n\n"
                        "Na máquina: launchctl kickstart -k "
                        "gui/$(id -u)/br.com.maestral.agente",
                    )
                    avisou_queda = True
                continue
            avisou_queda = False

            print(f"pedido de {chat}: {texto[:80]}", flush=True)
            digitar(chat)
            responder(chat, perguntar_ao_agente(texto))


def teste() -> None:
    chat = _chat_permitido()
    r = _api("sendMessage", {"chat_id": chat, "text": "Ponte do Telegram funcionando."})
    if r.get("ok"):
        print("mensagem de teste enviada.")
    else:
        print(f"falhou: {r.get('description')}")


if __name__ == "__main__":
    try:
        if "--teste" in sys.argv:
            teste()
        else:
            rodar()
    except KeyboardInterrupt:
        print("\nsaindo.")
    except SystemExit as e:
        print(e)
