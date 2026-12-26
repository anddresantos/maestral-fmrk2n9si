#!/usr/bin/env python3
"""
agente.py — o processo local do maestral.

Sobe um servidor em 127.0.0.1:8091 que o app do maestral chama. Ele:
  1. recebe um pedido em português
  2. manda ao Ollama com a instrução do chapéu certo e SÓ as ferramentas dele
  3. executa as ferramentas que o modelo pedir
  4. devolve o resultado ao modelo e repete (até um teto)
  5. devolve a resposta final

Nada aqui escreve em arquivo. Só leitura.

Uso:
  python3 agente.py
  python3 agente.py --porta 8091 --modelo motor-maestral
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

import ferramentas
import propostas
from chapeus import CHAPEUS, escolher_chapeu, esquema_ferramentas

OLLAMA = "http://localhost:11434"
MAX_RODADAS = 4          # teto de ciclo por pedido: impede laço com 8B
TIMEOUT_OLLAMA = 180     # segundos por chamada


def chamar_ollama(modelo: str, mensagens: list, nomes_ferramentas: list) -> dict:
    """Uma chamada ao Ollama. Devolve a mensagem do modelo."""
    corpo = {
        "model": modelo,
        "messages": mensagens,
        "stream": False,
        "options": {"temperature": 0.2, "num_ctx": 16384, "num_predict": 2048},
    }
    if nomes_ferramentas:
        corpo["tools"] = esquema_ferramentas(nomes_ferramentas)

    dados = json.dumps(corpo).encode("utf-8")
    req = urllib.request.Request(
        f"{OLLAMA}/api/chat",
        data=dados,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_OLLAMA) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.URLError as e:
        return {"erro": f"não falei com o Ollama em {OLLAMA}: {e}"}
    except json.JSONDecodeError:
        return {"erro": "o Ollama respondeu em formato inesperado"}


_PASTAS_CONHECIDAS = {
    "downloads": "~/Downloads",
    "download": "~/Downloads",
    "desktop": "~/Desktop",
    "area de trabalho": "~/Desktop",
    "área de trabalho": "~/Desktop",
    "documents": "~/Documents",
    "documentos": "~/Documents",
    "pictures": "~/Pictures",
    "imagens": "~/Pictures",
    "fotos": "~/Pictures",
    "movies": "~/Movies",
    "videos": "~/Movies",
    "vídeos": "~/Movies",
    "music": "~/Music",
    "musicas": "~/Music",
    "músicas": "~/Music",
}


def _pastas_no_pedido(pedido: str) -> list[str]:
    """As pastas permitidas que o pedido menciona, com caminho real."""
    t = (pedido or "").lower()
    achadas = []
    for palavra, caminho in _PASTAS_CONHECIDAS.items():
        if palavra in t:
            real = os.path.expanduser(caminho)
            if os.path.isdir(real) and caminho not in achadas:
                achadas.append(caminho)
    return achadas


def _dados_do_pedido(pedido: str) -> dict:
    """
    Le do disco o que o pedido evidentemente quer, antes do modelo abrir a boca.

    So faz o que e seguro e barato: tamanho total e contagem de uma pasta
    citada. Nada de decidir, apagar ou propor. Se o pedido nao cita pasta
    conhecida, devolve vazio e o modelo segue com as ferramentas dele.
    """
    vazio = {"resultados": [], "usadas": []}

    try:
        import ferramentas as _f
    except Exception:
        return vazio

    pastas = _pastas_no_pedido(pedido)
    if not pastas:
        return vazio

    # duas pastas no mesmo pedido viram duas leituras: e o que o usuario pediu
    resultados, usadas = [], []
    for caminho in pastas[:3]:
        try:
            r = _f.executar("tamanho_das_pastas", {"caminho": caminho})
        except Exception as e:
            resultados.append(f"{caminho}: falha ao ler ({type(e).__name__})")
            continue
        if "erro" in r:
            resultados.append(f"{caminho}: {r['erro']}")
            continue
        resultados.append(json.dumps(r, ensure_ascii=False))
        usadas.append("tamanho_das_pastas")

    return {"resultados": resultados, "usadas": usadas}


_PERGUNTA_DE_CONTAGEM = (
    r"quant[oa]s?\s+(arquivos?|pastas?|itens?)",
    r"quant[oa]s?\s+.*\s+(tem|existe|ha|há)",
    r"o que tem (de grande )?em\b",
    r"quanto (ocupa|pesa|tem)\b",
    r"tamanho d[ao]\b",
    r"ta?m(anho)?\s+total",
)


def _eh_pergunta_de_contagem(pedido: str) -> bool:
    """A pergunta e so numero de arquivo ou tamanho de pasta? Nao precisa de modelo."""
    import re as _re

    t = (pedido or "").strip().lower()
    if len(t) > 90:            # pergunta longa costuma ter contexto que importa
        return False
    return any(_re.search(p, t) for p in _PERGUNTA_DE_CONTAGEM)


def _resposta_de_contagem(pedido: str) -> dict | None:
    """
    Responde contagem e tamanho SEM passar pelo modelo.

    Por que existe: em 21/12, cinco respostas erradas seguidas para "quantos
    arquivos tem em Downloads". O dado estava certo na mao do modelo e ele
    omitia ou trocava o numero. Quando a pergunta e so numero, o 8B nao tem
    o que acrescentar — e tem muito a estragar.
    """
    pastas = _pastas_no_pedido(pedido)
    if not pastas:
        return None

    linhas = []
    for caminho in pastas[:3]:
        try:
            r = ferramentas.executar("tamanho_das_pastas", {"caminho": caminho})
        except Exception as e:
            linhas.append(f"{caminho}: falha ao ler ({type(e).__name__})")
            continue
        if "erro" in r:
            linhas.append(f"{caminho}: {r['erro']}")
            continue

        nome = os.path.basename(r["caminho"])
        qtd = r["total_arquivos"]
        tamanho = r["total_legivel"]
        linha = f"{nome}: {qtd} arquivo{'s' if qtd != 1 else ''}, {tamanho}"

        # Diz o que ficou de fora. Sem isto o numero parece errado quando o
        # usuario compara com o Finder, que conta outra coisa.
        fora = r.get("fora_da_conta") or {}
        if fora.get("total"):
            partes = []
            if fora.get("ocultos"):
                partes.append(f"{fora['ocultos']} oculto" + ("s" if fora["ocultos"] != 1 else ""))
            if fora.get("dentro_de_arquivo_app"):
                partes.append(
                    f"{fora['dentro_de_arquivo_app']} dentro de aplicativo"
                )
            linha += f" (fora da conta: {', '.join(partes)})"

        linhas.append(linha)

    if not linhas:
        return None

    return {
        "chapeu": "contagem direta",
        "resposta": "\n".join(linhas),
        "ferramentas_usadas": ["tamanho_das_pastas"],
        "rodadas": 0,
        "direto": True,
    }


def _trechos_da_base(pedido: str, quantos: int = 4) -> dict | None:
    """
    Procura o pedido na base de conhecimento e devolve os trechos.

    Isto e o que separa "chatbot que opina" de "assistente que sabe do seu
    material": o texto que o usuario deu entra na conversa como FONTE, antes
    do modelo. Ele responde dali, nao da memoria do treino.
    """
    try:
        import base_conhecimento
    except Exception:
        return None

    try:
        r = base_conhecimento.buscar(pedido, quantos=quantos)
    except Exception:
        return None

    if not r.get("ok") or not r.get("trechos"):
        return None
    return r


_TERMOS_DISCO = (
    "arquivo", "pasta", "downloads", "desktop", "documents", "documentos",
    "pictures", "movies", "music", "quarentena", "duplicat", "espaco",
    "disco", "ocupa", "tamanho", "grande", "apagar", "remover", "organiz",
)


def _fala_de_disco(pedido: str) -> bool:
    """O pedido trata de arquivo, pasta ou espaco? Se nao, e conhecimento geral."""
    t = (pedido or "").lower()
    return any(termo in t for termo in _TERMOS_DISCO)


def _consultar_externo(pedido: str) -> dict | None:
    """
    Nivel 3: quando a base local nao cobre, consulta uma IA de fora.

    Desligado por padrao. Se estiver desligado, devolve None e o modelo local
    responde — mesmo que a resposta seja "nao sei". Consulta paga nunca
    acontece sem o usuario ter ligado.
    """
    try:
        import externo
    except Exception:
        return None

    try:
        cfg = externo.estado()
    except Exception:
        return None
    if not cfg.get("ativo"):
        return None
    if not cfg.get("chave_configurada"):
        return {
            "chapeu": "base externa",
            "resposta": (
                f"O nível 3 está ligado para {cfg['provedor']}, mas falta a chave. "
                f"Cole a chave na aba Ajustes do app, em Arquivos."
            ),
            "ferramentas_usadas": [],
            "rodadas": 0,
        }

    try:
        r = externo.perguntar(pedido)
    except Exception as e:
        return {
            "chapeu": "base externa",
            "resposta": f"Não consegui consultar {cfg['provedor']}: {type(e).__name__}.",
            "ferramentas_usadas": [],
            "rodadas": 0,
        }

    if not r.get("ok"):
        return {
            "chapeu": "base externa",
            "resposta": (
                f"Seu material não cobre isso e a consulta externa falhou: {r.get('motivo')}."
            ),
            "ferramentas_usadas": [],
            "rodadas": 0,
        }

    # a resposta tem que DIZER que veio de fora: o usuario precisa saber que
    # aquilo nao e do material dele nem do modelo local.
    return {
        "chapeu": "base externa",
        "resposta": f"{r['texto']}\n\n— resposta de {r['provedor']}, fora da sua base local",
        "ferramentas_usadas": ["externo"],
        "rodadas": 0,
        "externo": True,
    }


def atender(pedido: str, modelo: str, chapeu_nome: str | None = None) -> dict:
    """
    Roda o ciclo do agente para um pedido.
    Devolve {"chapeu":..., "resposta":..., "ferramentas_usadas":[...], "rodadas":n}
    """
    # pergunta que e so numero nao passa pelo modelo
    if _eh_pergunta_de_contagem(pedido):
        direto = _resposta_de_contagem(pedido)
        if direto:
            return direto

    chapeu_nome = chapeu_nome or escolher_chapeu(pedido)
    chapeu = CHAPEUS.get(chapeu_nome)
    if not chapeu:
        return {"erro": f"chapéu desconhecido: {chapeu_nome}"}

    # Contexto deterministico: quando o pedido fala de uma pasta conhecida, o
    # Python le o disco ANTES do modelo entrar. Sem isso o 8B responde de
    # memoria ("0 arquivos", "/Downloads nao existe") e as travas tem que
    # corrigir depois, o que ja custou tres respostas erradas em 21/12.
    # Aqui o dado real entra na conversa como fato, nao como escolha do modelo.
    pre = _dados_do_pedido(pedido)

    mensagens = [
        {"role": "system", "content": chapeu["instrucao"]},
        {"role": "user", "content": pedido},
    ]

    usadas = []
    resultados = []  # o que as ferramentas devolveram, para conferir numeros

    # Base de conhecimento: se o material do usuario cobre o assunto, ele
    # entra como FONTE, antes das ferramentas de disco — a pergunta costuma
    # ser sobre conteudo, nao sobre tamanho de pasta.
    base = _trechos_da_base(pedido)

    # Quando a base NAO cobre de verdade, o nivel 3 entra.
    #
    # Ate agora o gatilho era "nao achou nada". O problema: material
    # desatualizado ACHA — casa uma palavra solta e parece que cobre. Era
    # exatamente o caso que ele descreveu ("o 3 quando o 1 estiver
    # desatualizado"), e ele nunca disparava.
    #
    # Agora a busca devolve COBERTURA (fracao dos termos da pergunta que a
    # base realmente tem). Abaixo de COBERTURA_MINIMA, a base nao serve de
    # fonte para esta pergunta: pergunta para fora (se ligado) em vez de
    # responder por cima do material velho.
    # 0.3 e nao 0.5: com o nome do arquivo entrando na busca (feito no
    # base_conhecimento), 0.33 ja e sinal forte de que o documento trata do
    # assunto. Em 0.5 uma pergunta com tres palavras de conteudo exigia duas
    # — e "lista de material do Fresno" (que casa no NOME do arquivo) era
    # descartada, fazendo o agente dizer "a lista esta vazia" com o
    # documento indexado.
    COBERTURA_MINIMA = 0.3
    base_cobre = bool(base) and base.get("cobertura", 1.0) >= COBERTURA_MINIMA

    if not base_cobre:
        externo = _consultar_externo(pedido)
        if externo:
            if base:
                externo["base_incompleta"] = {
                    "cobertura": base.get("cobertura"),
                    "faltou": base.get("faltou", []),
                    "arquivos": sorted({t["arquivo"] for t in base.get("trechos", [])}),
                }
            return externo

        # Sem nivel 3 ligado: NAO dizer "a base esta vazia" quando ela tem
        # material. Sao coisas diferentes, e confundir as duas faz o usuario
        # achar que perdeu os arquivos.
        if base and base.get("trechos"):
            arquivos = sorted({t["arquivo"] for t in base["trechos"]})
            nomes = ", ".join(arquivos[:3]) + (" e mais" if len(arquivos) > 3 else "")
            return {
                "chapeu": chapeu_nome,
                "resposta": (
                    f"Não achei isso no seu material. O mais próximo que tenho é "
                    f"{nomes} — quer que eu procure ali?"
                ),
                "ferramentas_usadas": ["base_conhecimento"],
                "rodadas": 0,
            }

        base = None
    if base:
        fontes = [f"[{t['arquivo']} — trecho {t['ordem']}]\n{t['texto']}" for t in base["trechos"]]
        mensagens.append(
            {
                "role": "system",
                "content": (
                    "TRECHOS DO MATERIAL DO USUARIO (fonte, use isto):\n\n"
                    + "\n\n".join(fontes)
                    + "\n\nResponda com base nestes trechos e diga de qual "
                    "arquivo veio. Se os trechos nao responderem a pergunta, "
                    "diga que o material nao cobre isso — nao complete com "
                    "conhecimento proprio."
                ),
            }
        )
        usadas.append("base_conhecimento")

    if pre["resultados"]:
        resultados.extend(pre["resultados"])
        usadas.extend(pre["usadas"])
        mensagens.append(
            {
                "role": "system",
                "content": (
                    "DADOS JA LIDOS DO DISCO (verdicao, nao invente outros):\n"
                    + "\n".join(pre["resultados"])
                    + "\n\nResponda usando estes numeros. Se precisar de outra "
                    "pasta, chame a ferramenta. Nao diga que um caminho nao "
                    "existe se ele esta na lista acima."
                ),
            }
        )
    for rodada in range(1, MAX_RODADAS + 1):
        resposta = chamar_ollama(modelo, mensagens, chapeu["ferramentas"])

        if "erro" in resposta:
            return {"erro": resposta["erro"], "chapeu": chapeu_nome, "rodadas": rodada}

        msg = resposta.get("message", {})
        chamadas = msg.get("tool_calls") or []

        if not chamadas:
            # O chapéu tem ferramenta e o modelo respondeu sem ler nada.
            # Antes de aceitar, insiste uma vez: "use a ferramenta".
            # Sem isso o 8B as vezes recusa de forma generica
            # ("Desculpe, mas nao posso ajudar com isso") e nao tenta.
            if (
                chapeu.get("ferramentas")
                and not usadas
                and rodada <= 2
                and msg.get("content")
            ):
                mensagens.append({"role": "assistant", "content": msg.get("content", "")})
                mensagens.append(
                    {
                        "role": "user",
                        "content": (
                            "Voce respondeu sem consultar nada. Use uma das suas ferramentas "
                            "agora para ver os arquivos e so depois responda. "
                            "Nao peca permissao e nao recuse: a pasta ja esta autorizada."
                        ),
                    }
                )
                continue

            # modelo respondeu sem pedir ferramenta: fim do ciclo
            conteudo = msg.get("content", "")
            correcao = (
                _checar_mentira(conteudo, usadas, chapeu)
                or _checar_sem_ferramenta(conteudo, usadas, chapeu)
                or _checar_numeros(conteudo, resultados)
                or _checar_contagem(conteudo, resultados)
            )
            if correcao is None and chapeu.get("ferramentas") and not usadas:
                # So e falha quando o PEDIDO era sobre arquivo/pasta. Em 22/12
                # 09:40 "qual a capital da Franca" caiu aqui e o agente
                # respondeu "nao olhei a pasta" — mensagem sem sentido, porque
                # nao havia pasta nenhuma no pedido. Sem isso, pergunta de
                # conhecimento geral recebe uma confissao sobre disco.
                if _pastas_no_pedido(pedido) or _fala_de_disco(pedido):
                    correcao = (
                        "Respondi sem olhar a pasta, então não vale. "
                        "Me peça de novo que eu abro os arquivos antes."
                    )
            return {
                "chapeu": chapeu_nome,
                "resposta": correcao or conteudo,
                "ferramentas_usadas": usadas,
                "rodadas": rodada,
                **({"resposta_substituida": True} if correcao else {}),
            }

        # registra a mensagem do modelo (com as chamadas) no histórico
        mensagens.append(msg)

        for chamada in chamadas:
            fn = chamada.get("function", {})
            nome = fn.get("name", "")
            args = fn.get("arguments", {})
            if isinstance(args, str):
                try:
                    args = json.loads(args)
                except json.JSONDecodeError:
                    args = {}

            if nome not in chapeu["ferramentas"]:
                resultado = {
                    "recusado": True,
                    "motivo": f"a ferramenta '{nome}' não pertence a este chapéu ({chapeu_nome}).",
                }
            else:
                resultado = ferramentas.executar(nome, args)

            usadas.append(nome)
            texto_resultado = json.dumps(resultado, ensure_ascii=False)
            resultados.append(texto_resultado)
            mensagens.append({
                "role": "tool",
                "tool_name": nome,
                "content": texto_resultado,
            })

    # estourou o teto de rodadas
    return {
        "chapeu": chapeu_nome,
        "resposta": "Não consegui fechar essa. Me faça uma pergunta mais "
        "específica que eu tento de novo.",
        "ferramentas_usadas": usadas,
        "rodadas": MAX_RODADAS,
        "incompleto": True,
    }



# ---------------------------------------------------------------------------
# trava contra resposta inventada
# ---------------------------------------------------------------------------

# palavras que afirmam ter proposto algo
_AFIRMA_PROPOSTA = (
    "propus",
    "proposta",
    "proposto",
    "enviei para a quarentena",
    "mandei para a quarentena",
    "vou remover",
    "removi",
    "movi para",
    "apaguei",
    "já está na quarentena",
    "ja esta na quarentena",
)


# afirmações sobre o disco que só podem vir de uma ferramenta.
# Só entra aqui frase que AFIRMA fato sobre arquivo — pergunta fica de fora.
_AFIRMA_DISCO = (
    "não está dentro das pastas",
    "nao esta dentro das pastas",
    "fora das pastas permitidas",
    "não é permitid",
    "nao e permitid",
    "pasta protegida",
    "proibid",
    "recusou",
    "não existe",
    "nao existe",
    "achei",
    "encontrei",
    "tem ",
    "há ",
    "são ",
    "é de ",
)


def _checar_numeros(resposta: str, resultados: list) -> str | None:
    """
    Confere se os numeros de tamanho na resposta vieram de uma ferramenta.

    Em 21/12 20:52 o Radar respondeu "3 arquivos acima de 50 MB, 545 MB no
    total, o maior TDR Prism.zip 236 MB" — copia literal de um exemplo que eu
    tinha escrito no prompt dele. Nenhuma ferramenta tinha devolvido aquilo.

    Agora, numero de MB/GB na resposta tem que existir em algum resultado de
    ferramenta. Se nao existir, a resposta e substituida.
    """
    texto = resposta or ""
    if not texto:
        return None

    # junta tudo que as ferramentas devolveram, em texto
    bruto = " ".join(resultados).lower()
    if not bruto:
        return None

    import re as _re

    FATOR = {"kb": 1024, "mb": 1024**2, "gb": 1024**3, "tb": 1024**4}

    def _em_bytes(numero: str, unidade: str) -> float | None:
        """Converte '1,5' + 'GB' em bytes, para comparar unidades diferentes."""
        try:
            return float(numero.replace(".", "").replace(",", ".")) * FATOR[unidade]
        except (ValueError, KeyError):
            return None

    # todo tamanho que as ferramentas devolveram, convertido para bytes
    valores_reais = []
    for n, u in _re.findall(r"(\d+(?:[\.,]\d+)?)\s*(kb|mb|gb|tb)", bruto):
        v = _em_bytes(n, u)
        if v is not None:
            valores_reais.append(v)
    # e os bytes crus, quando a ferramenta devolve o numero puro
    for v in _re.findall(r'"bytes[a-z_]*":\s*(\d+)', bruto):
        valores_reais.append(float(v))

    # "545 MB", "1,2 GB", "236MB"
    achados = _re.findall(r"(\d+(?:[\.,]\d+)?)\s*(mb|gb|kb|tb)", texto.lower())
    if not achados:
        return None

    for numero, unidade in achados:
        valor = _em_bytes(numero, unidade)
        if valor is None:
            continue
        # tolerancia de 2%: arredondamento de "8,0 MB" para "8 MB" e vice-versa
        achou = any(
            abs(valor - real) <= max(valor * 0.02, 1024) for real in valores_reais
        )
        if not achou:
            return (
                "Não vou responder isso: eu ia citar um tamanho que não conferi "
                "em lugar nenhum. Me peça de novo e eu olho a pasta primeiro."
            )

    return None


def _checar_contagem(resposta: str, resultados: list) -> str | None:
    """
    Confere se a CONTAGEM de arquivos/pastas veio de uma ferramenta.

    Em 21/12 23:00 o Radar respondeu "Downloads tem 0 pastas legíveis e 10
    arquivos" e logo abaixo "Downloads: 0 arquivos, Desktop: 0 arquivos...".
    A trava de MB/GB nao pegou porque nao havia tamanho nenhum na frase: a
    invencao era de CONTAGEM. As pastas tinham arquivos.

    Regra: todo "N arquivos" ou "N pastas" na resposta tem que aparecer como
    numero numa das ferramentas chamadas nesta conversa.
    """
    texto = resposta or ""
    if not texto:
        return None

    bruto = " ".join(resultados).lower()
    if not bruto:
        return None

    import re as _re

    # Contagens que as ferramentas devolveram, por TIPO. Comparar so o numero
    # solto nao serve: "0" aparece como tamanho de pasta vazia e deixaria
    # passar um "0 arquivos" inventado. Aqui o par (numero, tipo) e conferido.
    contagens_reais = set(
        _re.findall(
            r'"(?:quantidade|total_arquivos|arquivos|arquivos_soltos_bytes|'
            r'total_bytes)":\s*(\d+)',
            bruto,
        )
    )
    # tambem os "N arquivos" que aparecem em texto dentro dos resultados
    for n, tipo in _re.findall(
        r"(\d+)\s*(?:arquivos?|pastas?|itens?|subpastas?)\b", bruto
    ):
        contagens_reais.add(n)

    # "10 arquivos", "0 pastas", "3 pastas legiveis"
    achados = _re.findall(
        r"(\d+)\s*(?:arquivos?|pastas?|itens?|subpastas?)\b", texto.lower()
    )
    if not achados:
        return None

    if not contagens_reais:
        return None  # nenhuma ferramenta devolveu contagem: nao da para conferir

    inventados = [n for n in achados if n not in contagens_reais]
    if not inventados:
        return None

    return (
        "Não vou responder isso: eu ia dar uma contagem que não conferi. "
        "Me peça de novo e eu conto de verdade."
    )


def _checar_sem_ferramenta(resposta: str, ferramentas_usadas: list, chapeu: dict) -> str | None:
    """
    Rede embaixo do trapézio, versão larga: o chapéu tem ferramentas para ler
    o disco, o modelo não chamou nenhuma, e ainda assim falou de arquivo,
    tamanho, pasta ou recusa. Isso é invenção.

    Aconteceu em 21/12 20:43: o Radar de Captura respondeu "a pasta solicitada
    não está dentro das pastas permitidas" sem ter chamado ferramenta nenhuma —
    e listou pastas que nem existem (disse "Vídeos", o certo é "Movies").
    """
    if ferramentas_usadas:
        return None  # chamou alguma coisa: a trava de mentira cuida do resto
    if not chapeu.get("ferramentas"):
        return None  # chapéu que não lê o disco não precisa

    texto = (resposta or "").strip().lower()
    if not any(t in texto for t in _AFIRMA_DISCO):
        return None

    # pergunta não afirma nada: deixa passar
    if texto.endswith("?"):
        return None

    return (
        "Não respondi de verdade: falei dos seus arquivos sem ter aberto a pasta. "
        "Me pergunte outra vez que eu olho antes de responder."
    )


def _checar_mentira(resposta: str, ferramentas_usadas: list, chapeu: dict) -> str | None:
    """
    Devolve um texto de correcao quando o modelo afirma ter proposto algo
    sem ter chamado a ferramenta que propoe.

    O llama3.1:8b inventa com confianca. Este bloco e a rede embaixo do trapézio:
    se ele disser "propus remover X" e 'propor_remocao' nao estiver na lista,
    a resposta e trocada — o usuario nao ve promessa que nao aconteceu.
    """
    if "propor_remocao" not in chapeu.get("ferramentas", []):
        return None  # este chapeu nao propoe; a trava nao se aplica

    if "propor_remocao" in ferramentas_usadas:
        return None  # chamou de verdade

    texto = (resposta or "").lower()
    afirmou = [p for p in _AFIRMA_PROPOSTA if p in texto]
    if not afirmou:
        return None

    return (
        "Não propus nada, então não apareceu nada na sua lista. "
        "Me diga o nome exato do arquivo, ou peça para eu listar a pasta primeiro."
    )


PAGINA = """<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>maestral \u2014 agente</title>
<style>
 body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      max-width:820px;margin:0 auto;padding:24px 20px 80px;background:#0d1117;color:#e6edf3}
 h1{font-size:20px;margin:0 0 4px}
 .sub{color:#8b949e;font-size:13px;margin-bottom:22px}
 textarea{width:100%;box-sizing:border-box;min-height:76px;padding:12px;border-radius:10px;
      border:1px solid #30363d;background:#161b22;color:#e6edf3;font:inherit;font-size:15px;resize:vertical}
 button{margin-top:10px;padding:11px 22px;border-radius:10px;border:0;background:#238636;
      color:#fff;font:inherit;font-weight:600;cursor:pointer}
 button:disabled{background:#30363d;color:#8b949e;cursor:default}
 .row{display:flex;align-items:center;gap:12px;margin-top:8px}
 .tag{font-size:13px;color:#8b949e}
 .card{margin-top:22px;padding:16px;border-radius:10px;border:1px solid #30363d;background:#161b22}
 .chapeu{display:inline-block;font-size:12px;padding:3px 9px;border-radius:99px;
      background:#1f6feb22;border:1px solid #1f6feb55;color:#79c0ff;margin-bottom:10px}
 .resp{white-space:pre-wrap;line-height:1.55}
 .meta{margin-top:12px;font-size:12px;color:#8b949e;border-top:1px solid #21262d;padding-top:8px}
 .err{color:#ff7b72}
 .ex{margin-top:18px;font-size:13px;color:#8b949e;line-height:1.9}
 .ex a{color:#79c0ff;cursor:pointer;text-decoration:none;border-bottom:1px dotted #1f6feb66}
</style></head><body>
<h1>maestral \u00b7 agente local</h1>
<div class="sub">Pergunte em portugu\u00eas. Ele l\u00ea seus arquivos e prop\u00f5e; nada sai do lugar sem voc\u00ea aprovar.</div>
<textarea id="q" placeholder="o que tem de grande em Downloads?"></textarea>
<div class="row"><button id="b">Perguntar</button><span class="tag" id="t"></span></div>
<div id="out"></div>
<div class="ex">
 <b>Exemplos:</b><br>
 <a data-q="o que tem de grande em Downloads?">o que tem de grande em Downloads?</a> \u00b7
 <a data-q="posso apagar o arquivo X?">posso apagar o arquivo X?</a> \u00b7
 <a data-q="me d\u00e1 alternativas para organizar Downloads">me d\u00e1 alternativas para organizar Downloads</a>
</div>
<script>
const q=document.getElementById('q'),b=document.getElementById('b'),
      out=document.getElementById('out'),t=document.getElementById('t');
document.querySelectorAll('.ex a').forEach(a=>a.onclick=()=>{q.value=a.dataset.q;q.focus()});
async function ask(){
  const p=q.value.trim(); if(!p) return;
  b.disabled=true; t.textContent='pensando...';
  const ini=Date.now();
  try{
    const r=await fetch('/perguntar',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({pedido:p})});
    const d=await r.json(); const s=((Date.now()-ini)/1000).toFixed(1);
    if(d.erro){out.innerHTML=`<div class="card"><div class="resp err">${d.erro}</div></div>`}
    else{
      const ts=(d.ferramentas_usadas||[]).join(', ')||'nenhuma';
      out.innerHTML=`<div class="card"><div class="chapeu">${d.chapeu||'?'}</div>`
        +`<div class="resp">${(d.resposta||'').replace(/[<>]/g,c=>c==='<'?'&lt;':'&gt;')}</div>`
        +`<div class="meta">${d.rodadas} rodada(s) \u00b7 ${s}s \u00b7 ferramentas: ${ts}</div></div>`;
    }
    t.textContent='';
  }catch(e){
    out.innerHTML=`<div class="card"><div class="resp err">N\u00e3o consegui falar com o agente: ${e.message}</div></div>`;
    t.textContent='';
  }
  b.disabled=false;
}
b.onclick=ask;
q.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter')ask()});
</script></body></html>"""

class Handler(BaseHTTPRequestHandler):
    modelo = "motor-maestral"

    def _responder(self, codigo: int, corpo: dict):
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        # o app roda em outra origem (localhost:4173)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(dados)

    def do_OPTIONS(self):
        self._responder(204, {})

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            corpo = PAGINA.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(corpo)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(corpo)
            return
        if self.path == "/varredura":
            # o ultimo retrato gravado, sem varrer de novo
            try:
                import varredura
                self._responder(200, varredura.ultima())
            except Exception as e:
                self._responder(500, {"erro": f"falha ao ler a varredura: {e}"})
            return
        if self.path == "/ajustes":
            try:
                import ajustes
                self._responder(200, ajustes.resumo())
            except Exception as e:
                self._responder(500, {"erro": f"falha nos ajustes: {type(e).__name__}: {e}"})
            return
        if self.path == "/base-estado":
            try:
                import base_conhecimento
                self._responder(200, base_conhecimento.estado())
            except Exception as e:
                self._responder(500, {"erro": f"base indisponivel: {type(e).__name__}: {e}"})
            return
        if self.path == "/corrigir-previa":
            try:
                import corrigir
                self._responder(200, corrigir.previa())
            except Exception as e:
                self._responder(500, {"erro": f"falha na prévia: {e}"})
            return
        if self.path == "/backups":
            try:
                import corrigir
                self._responder(200, corrigir.listar_backups())
            except Exception as e:
                self._responder(500, {"erro": f"falha ao listar backups: {e}"})
            return
        if self.path == "/diagnostico":
            try:
                import diagnostico
                estado = diagnostico.ler_estado()
                dados = diagnostico.diagnosticar(estado)
            except Exception as e:
                self._responder(503, {"erro": f"diagnostico indisponivel: {e}"})
                return
            self._responder(200, dados)
            return
        if self.path.startswith("/candidatos"):
            # varredura deterministica: nao passa pelo modelo
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query)
            pasta = (q.get("pasta") or [""])[0]
            try:
                minimo = int((q.get("minimo_mb") or ["100"])[0])
            except ValueError:
                minimo = 100
            try:
                dados = ferramentas.executar(
                    "candidatos", {"pasta": pasta, "tamanho_min_mb": minimo}
                )
            except Exception as e:
                self._responder(500, {"erro": f"falha na varredura: {e}"})
                return
            self._responder(400 if "erro" in dados else 200, dados)
            return
        if self.path == "/propostas":
            try:
                dados = propostas.pendentes()
            except Exception as e:
                self._responder(500, {"erro": f"falha ao ler as propostas: {e}"})
                return
            self._responder(200, dados)
            return
        if self.path == "/quarentena":
            try:
                import quarentena as q
                dados = q.listar()
            except Exception as e:
                self._responder(500, {"erro": f"falha ao ler a quarentena: {e}"})
                return
            self._responder(200, dados)
            return
        if self.path == "/saude":
            ok = False
            try:
                with urllib.request.urlopen(f"{OLLAMA}/api/tags", timeout=5) as r:
                    ok = r.status == 200
            except Exception:
                ok = False
            self._responder(200, {
                "agente": "ok",
                "ollama": "ok" if ok else "fora do ar",
                "modelo": self.modelo,
                "chapeus": list(CHAPEUS.keys()),
            })
        else:
            self._responder(404, {"erro": "use / (a pagina), GET /saude ou POST /perguntar"})

    def do_POST(self):
        if self.path not in (
            "/perguntar",
            "/aprovar",
            "/recusar",
            "/propor",
            "/restaurar",
            "/corrigir",
            "/restaurar-backup",
            "/varrer",
            "/remover-parte",
            "/ajustes",
            "/base-indexar",
            "/base-buscar",
        ):
            self._responder(404, {"erro": "roteiro desconhecido"})
            return
        tamanho = int(self.headers.get("Content-Length", 0))
        try:
            corpo = json.loads(self.rfile.read(tamanho).decode("utf-8"))
        except Exception:
            self._responder(400, {"erro": "corpo inválido, esperado JSON"})
            return

        # ajustes: a tela escolhe o que antes era script no Terminal.
        if self.path == "/ajustes":
            try:
                import ajustes
            except Exception as e:
                self._responder(500, {"erro": f"modulo de ajustes indisponivel: {e}"})
                return

            acao = (corpo.get("acao") or "").strip()

            if acao == "commit-intervalo":
                r = ajustes.commit_definir(corpo.get("intervalo", ""))
            elif acao == "commit-agora":
                r = ajustes.commit_agora()
            elif acao == "commit-previa":
                r = ajustes.commit_previa()
            elif acao == "externo-ativar":
                r = ajustes.externo_definir(
                    ativo=bool(corpo.get("ativo")),
                    provedor=corpo.get("provedor") or None,
                )
            elif acao == "externo-chave":
                r = ajustes.externo_chave(
                    corpo.get("chave", ""), corpo.get("provedor", "claude")
                )
            elif acao == "externo-testar":
                r = ajustes.externo_testar()
            elif acao == "varredura-limite":
                r = ajustes.varredura_definir(corpo.get("limite_mb", 300))
            elif acao == "base-pasta":
                try:
                    import base_conhecimento as bc
                    r = bc.definir_pasta(corpo.get("pasta", ""))
                    if r.get("ok"):
                        r["indexou"] = bc.indexar(recriar=True)
                except Exception as e:
                    r = {"erro": f"{type(e).__name__}: {e}"}
            else:
                r = {"erro": f"acao desconhecida: {acao}"}

            self._responder(400 if "erro" in r else 200, r)
            return

        # base de conhecimento: indexar e buscar pela tela
        if self.path == "/base-indexar":
            try:
                import base_conhecimento
                r = base_conhecimento.indexar(recriar=bool(corpo.get("recriar")))
                # SEMPRE 200: o pedido foi atendido, mesmo que nenhum arquivo
                # tenha dado texto. Antes eu devolvia 400 quando ok=False, e
                # isso fazia o bot mostrar "HTTP Error 400" em vez do motivo
                # real ("sem texto util — digitalizado?"). 400 e para pedido
                # malformado, nao para "esse PDF nao tem texto".
                self._responder(200, r)
            except Exception as e:
                self._responder(500, {"erro": f"falha ao indexar: {type(e).__name__}: {e}"})
            return

        if self.path == "/base-buscar":
            try:
                import base_conhecimento
                pergunta = (corpo.get("pergunta") or "").strip()
                if not pergunta:
                    self._responder(400, {"erro": "pergunta vazia"})
                    return
                r = base_conhecimento.buscar(pergunta, int(corpo.get("quantos") or 5))
                self._responder(200 if r.get("ok") else 404, r)
            except Exception as e:
                self._responder(500, {"erro": f"falha na busca: {type(e).__name__}: {e}"})
            return

        # propor: a tela pede a proposta direto, sem passar pelo modelo.
        # O modelo de 8B inventava recusa ("nao posso apagar fora das pastas
        # permitidas") para arquivo dentro de Downloads. Aqui quem escolhe o
        # arquivo e o usuario, clicando na lista de candidatos.
        if self.path == "/propor":
            caminho = (corpo.get("caminho") or "").strip()
            if not caminho:
                self._responder(400, {"erro": "campo 'caminho' vazio"})
                return
            try:
                resultado = ferramentas.executar(
                    "propor_remocao",
                    {
                        "caminho": caminho,
                        "motivo": corpo.get("motivo", ""),
                        "risco": corpo.get("risco", "medio"),
                    },
                )
            except Exception as e:
                self._responder(500, {"erro": f"falha ao propor: {type(e).__name__}: {e}"})
                return
            self._responder(400 if "erro" in resultado else 200, resultado)
            return

        # remover-parte: tira UMA parte do cerebro, com o que dependia dela.
        if self.path == "/remover-parte":
            alvo = (corpo.get("id") or corpo.get("nome") or "").strip()
            if not alvo:
                self._responder(400, {"erro": "informe 'id' ou 'nome' da parte"})
                return
            try:
                import corrigir
                resultado = corrigir.remover_parte(alvo)
            except Exception as e:
                self._responder(500, {"erro": f"falha ao remover: {type(e).__name__}: {e}"})
                return
            self._responder(400 if "erro" in resultado else 200, resultado)
            return

        # varrer: examina as pastas e grava o retrato. NAO move nem apaga nada.
        if self.path == "/varrer":
            try:
                import varredura
                resultado = varredura.varrer(ferramentas)
            except Exception as e:
                self._responder(500, {"erro": f"falha na varredura: {type(e).__name__}: {e}"})
                return
            self._responder(200 if resultado.get("ok") else 400, resultado)
            return

        # corrigir: conserta as duplicatas do cerebro. Faz backup antes.
        if self.path == "/corrigir":
            try:
                import corrigir
                resultado = corrigir.aplicar_correcoes()
            except Exception as e:
                self._responder(500, {"erro": f"falha ao corrigir: {type(e).__name__}: {e}"})
                return
            self._responder(400 if "erro" in resultado else 200, resultado)
            return

        # restaurar-backup: volta o cerebro ao estado de um backup.
        if self.path == "/restaurar-backup":
            nome = (corpo.get("nome") or "").strip()
            if not nome:
                self._responder(400, {"erro": "campo 'nome' vazio"})
                return
            try:
                import corrigir
                resultado = corrigir.restaurar_backup(nome)
            except Exception as e:
                self._responder(500, {"erro": f"falha ao restaurar: {type(e).__name__}: {e}"})
                return
            self._responder(400 if "erro" in resultado else 200, resultado)
            return

        # restaurar: devolve um item da quarentena ao lugar original.
        # Nao sobrescreve: se o caminho ja tem arquivo, recusa com 'conflito'.
        if self.path == "/restaurar":
            ident = (corpo.get("id") or "").strip()
            if not ident:
                self._responder(400, {"erro": "campo 'id' vazio"})
                return
            try:
                import quarentena as q
                resultado = q.restaurar(ident)
            except Exception as e:
                self._responder(500, {"erro": f"falha ao restaurar: {type(e).__name__}: {e}"})
                return
            codigo = 200
            if "erro" in resultado:
                codigo = 409 if resultado.get("conflito") else 400
            self._responder(codigo, resultado)
            return

        # aprovar e recusar: o unico caminho que toca no disco do usuario
        if self.path in ("/aprovar", "/recusar"):
            ident = (corpo.get("id") or "").strip()
            if not ident:
                self._responder(400, {"erro": "campo 'id' vazio"})
                return
            try:
                if self.path == "/aprovar":
                    resultado = propostas.aprovar(ident)
                else:
                    resultado = propostas.recusar(ident, corpo.get("motivo", ""))
            except Exception as e:
                self._responder(500, {"erro": f"falha ao executar: {type(e).__name__}: {e}"})
                return
            codigo = 409 if "erro" in resultado and "já está" in str(resultado.get("erro")) else (
                400 if "erro" in resultado else 200
            )
            self._responder(codigo, resultado)
            return

        pedido = (corpo.get("pedido") or "").strip()
        if not pedido:
            self._responder(400, {"erro": "campo 'pedido' vazio"})
            return

        resultado = atender(pedido, self.modelo, corpo.get("chapeu"))
        self._responder(200, resultado)

    def log_message(self, formato, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), formato % args))


def main():
    global OLLAMA
    p = argparse.ArgumentParser()
    p.add_argument("--porta", type=int, default=8091)
    p.add_argument("--modelo", default="motor-maestral")
    p.add_argument("--ollama", default=OLLAMA)
    args = p.parse_args()

    OLLAMA = args.ollama
    Handler.modelo = args.modelo

    servidor = HTTPServer(("127.0.0.1", args.porta), Handler)
    print(f"agente no ar em http://127.0.0.1:{args.porta}")
    print(f"  abra no navegador: http://127.0.0.1:{args.porta}/")
    print(f"  modelo: {args.modelo}  |  ollama: {OLLAMA}")
    print(f"  chapéus: {', '.join(CHAPEUS.keys())}")
    print(f"  pastas permitidas: {', '.join(ferramentas.PASTAS_PERMITIDAS)}")
    print("Ctrl+C para parar.")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nparado.")


if __name__ == "__main__":
    main()
