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

    # rodapé curto: qual chapéu respondeu
    chapeu = d.get("chapeu")
    if chapeu:
        resposta += f"\n\n— {chapeu}"
    return resposta


PASTA_BASE_PADRAO = os.path.expanduser("~/Documentos/maestral-base")
ARQ_CONFIG_PASTA = os.path.expanduser("~/.maestral/base-pasta.txt")
AGENTE_INDEXAR = "http://127.0.0.1:8091/base-indexar"
AGENTE_ESTADO_BASE = "http://127.0.0.1:8091/base-estado"


def _pasta_base() -> str:
    """Onde o material fica — a mesma configuracao que o base_conhecimento usa."""
    try:
        if os.path.exists(ARQ_CONFIG_PASTA):
            with open(ARQ_CONFIG_PASTA, encoding="utf-8") as f:
                escolhida = f.read().strip()
            if escolhida:
                return os.path.expanduser(escolhida)
    except Exception:
        pass
    return PASTA_BASE_PADRAO


def _baixar_arquivo(file_id: str, destino: str) -> tuple[bool, str]:
    """
    Baixa um arquivo do Telegram para o disco.

    O Telegram nao deixa baixar direto: primeiro getFile devolve o file_path,
    depois o download sai de /file/bot<token>/<file_path>.
    """
    r = _api("getFile", {"file_id": file_id})
    if not r.get("ok"):
        return False, r.get("description", "getFile falhou")

    caminho_remoto = (r.get("result") or {}).get("file_path")
    if not caminho_remoto:
        return False, "o Telegram nao devolveu o caminho do arquivo"

    url = f"https://api.telegram.org/file/bot{_token()}/{caminho_remoto}"
    try:
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with urllib.request.urlopen(url, timeout=180) as resp:
            dados = resp.read()
        with open(destino, "wb") as f:
            f.write(dados)
    except Exception as e:
        return False, f"{type(e).__name__}: {e}"

    return True, f"{len(dados)} bytes"


def _indexar() -> dict:
    """Pede ao agente para indexar a base. Devolve a resposta."""
    corpo = json.dumps({"recriar": True}).encode()
    req = urllib.request.Request(
        AGENTE_INDEXAR, data=corpo, headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.loads(r.read().decode())
    except Exception as e:
        return {"erro": f"{type(e).__name__}: {e}"}


def receber_arquivo(chat: str, msg: dict) -> bool:
    """
    Trata documento/arquivo mandado no Telegram: salva na base e indexa.

    Antes o bot olhava so msg['text'] e ignorava arquivo em silencio — o
    usuario mandava o PDF e nao acontecia nada. Agora o arquivo entra na
    pasta da base e o indice e refeito na hora.
    """
    doc = msg.get("document") or {}
    audio = msg.get("audio") or {}

    # foto e video nao servem para a base textual
    if msg.get("photo") or msg.get("video") or msg.get("voice") or msg.get("sticker"):
        responder(
            chat,
            "Isso eu nao consigo ler. A base aceita PDF, DOCX, TXT e MD.",
        )
        return True

    if not doc and not audio:
        return False

    info = doc or audio
    nome = info.get("file_name") or "arquivo-sem-nome"
    file_id = info.get("file_id")
    if not file_id:
        responder(chat, "Recebi o arquivo mas nao consegui identificar.")
        return True

    ext = os.path.splitext(nome)[1].lower()
    aceitos = (".pdf", ".docx", ".txt", ".md", ".csv", ".json")
    if ext not in aceitos:
        responder(
            chat,
            f"Nao indexo {ext or 'esse formato'}. A base aceita PDF, DOCX, TXT e MD.",
        )
        return True

    # nome seguro: sem barra, sem .. e sem sobrepor
    limpo = os.path.basename(nome).replace("/", "_")
    pasta = _pasta_base()
    destino = os.path.join(pasta, limpo)
    if os.path.exists(destino):
        raiz, e = os.path.splitext(destino)
        destino = f"{raiz}-{int(time.time())}{e}"

    digitar(chat)
    ok, detalhe = _baixar_arquivo(file_id, destino)
    if not ok:
        responder(chat, f"Nao consegui baixar o arquivo: {detalhe}")
        return True

    r = _indexar()
    if r.get("erro"):
        responder(
            chat,
            f"Salvei {limpo}, mas a indexacao falhou: {r['erro']}\n\n"
            f"O arquivo esta em {pasta}",
        )
        return True

    # diz o que entrou de fato, lendo o relatorio por arquivo
    detalhe_arq = None
    for d in r.get("detalhe") or []:
        if d.get("arquivo") == limpo:
            detalhe_arq = d
            break

    if detalhe_arq is None:
        # pode ter entrado com outro nome (renomeado por duplicata)
        for d in r.get("detalhe") or []:
            if d.get("ok") and limpo in str(d.get("arquivo", "")):
                detalhe_arq = d
                break

    trechos = (detalhe_arq or {}).get("trechos")
    if trechos:
        responder(
            chat,
            f"Estudei: {limpo}\n"
            f"{trechos} trecho(s) guardado(s).\n\n"
            f"Pergunte o que quiser sobre ele.",
        )
    elif detalhe_arq is not None:
        responder(
            chat,
            f"Salvei {limpo}, mas nao saiu texto dele.\n\n"
            f"Provavelmente e PDF escaneado (foto de papel) — esse precisa de OCR, "
            f"que eu ainda nao faco.",
        )
    else:
        n = r.get("indexados", 0)
        responder(
            chat,
            f"Salvei {limpo}. Base agora com {n} documento(s) indexado(s).\n\n"
            f"Se o texto nao saiu, pode ser PDF escaneado.",
        )
    return True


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
            # arquivo manda antes de texto: antes o bot ignorava documento
            # em silencio e o usuario nao entendia por que nada acontecia
            if receber_arquivo(chat, msg):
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
