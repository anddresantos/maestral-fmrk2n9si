#!/usr/bin/env python3
"""
base_conhecimento.py — o maestral consulta o material que voce deu a ele.

COMO FUNCIONA, EM TRES PASSOS:
  1. VOCOE joga o arquivo em ~/Downloads/1-agente/base/  (PDF, txt, md, docx)
  2. rodar:  python3 base_conhecimento.py --indexar
     Ele extrai o texto, quebra em trechos e guarda no banco local.
  3. o agente, ao responder, busca os trechos mais parecidos com a pergunta
     e coloca na frente do modelo.

POR QUE TRECHOS E NAO O ARQUIVO INTEIRO:
  O modelo tem 16384 tokens de contexto (~12 mil palavras). Uma apostila de
  300 paginas nao cabe. Ele consulta 5 trechos por vez — como uma pessoa
  folheando o indice, nao decorando o livro.

POR QUE SEM MODELO DE EMBEDDING:
  Gerar vetor com modelo exigiria baixar outro modelo e mais RAM num M2 sem
  ventoinha. Aqui a busca e por PALAVRA (BM25 simplificado): funciona bem em
  texto tecnico, e e possivel explicar por que um trecho foi escolhido.

REGRA: isto NAO altera nenhum arquivo seu. So le a pasta base/ e escreve no
banco em ~/.maestral/base/.
"""

import argparse
import json
import math
import os
import re
import sqlite3
import sys
import time
import unicodedata

PASTA_DADOS = os.path.expanduser("~/.maestral/base")
BANCO = os.path.join(PASTA_DADOS, "conhecimento.db")

# Onde o material fica.
#
# Antes era ~/Downloads/1-agente/base — e isso era uma armadilha: Downloads e
# a pasta que o usuario esvazia quando precisa de espaco, e ele ja apagou o
# projeto inteiro por engano uma vez. Documentos e onde documento mora.
#
# Fica configuravel sem mexer no codigo: o arquivo ~/.maestral/base-pasta.txt
# guarda o caminho escolhido. Assim da para mudar de lugar sem reinstalar.
# A pasta de documentos do sistema, com o nome REAL no disco.
#
# O Finder mostra "Documentos" traduzido, mas no disco a pasta chama
# "Documents" — e usar "~/Documentos" criava uma pasta PARALELA na home, que
# nao aparecia no Finder ao lado das outras e o usuario nao achava. Era um
# erro de endereco, nao de permissao.
def _pasta_documentos() -> str:
    lar = os.path.expanduser("~")
    for nome in ("Documents", "Documentos"):
        caminho = os.path.join(lar, nome)
        if os.path.isdir(caminho):
            return caminho
    # nenhuma existe: cria a do sistema (o macOS traduz no Finder)
    return os.path.join(lar, "Documents")


PASTA_PADRAO = os.path.join(_pasta_documentos(), "maestral-base")
ARQ_CONFIG_PASTA = os.path.expanduser("~/.maestral/base-pasta.txt")


def pasta_base() -> str:
    """Onde o material esta agora: configuracao salva, ou o padrao."""
    try:
        if os.path.exists(ARQ_CONFIG_PASTA):
            with open(ARQ_CONFIG_PASTA, encoding="utf-8") as f:
                escolhida = f.read().strip()
            if escolhida:
                return os.path.expanduser(escolhida)
    except Exception:
        pass
    return PASTA_PADRAO


def definir_pasta(nova: str) -> dict:
    """Grava onde o material passa a morar. Cria a pasta se faltar."""
    nova = os.path.expanduser((nova or "").strip())
    if not nova:
        return {"erro": "caminho vazio"}
    if not os.path.isabs(nova):
        return {"erro": "use caminho completo, comecando com ~/ ou /"}

    try:
        os.makedirs(nova, exist_ok=True)
    except Exception as e:
        return {"erro": f"nao consegui criar a pasta: {type(e).__name__}: {e}"}

    # Se a pasta antiga (~/Documentos, criada por engano pelo meu codigo)
    # existe e tem arquivo, avisa — o usuario precisa saber que o material
    # dele ficou no lugar errado.
    aviso = ""
    errada = os.path.join(os.path.expanduser("~"), "Documentos")
    if os.path.isdir(errada):
        try:
            quantos = sum(
                1
                for _, _, nomes in os.walk(errada)
                for n in nomes
                if not n.startswith(".")
            )
            if quantos:
                aviso = (
                    f"ATENCAO: existe {errada} com {quantos} arquivo(s). "
                    f"Essa pasta foi criada por engano; os arquivos estao la. "
                    f"Copie para {nova} e apague a antiga."
                )
        except Exception:
            pass

    if not os.path.isdir(nova):
        return {"erro": f"{nova} existe mas nao e uma pasta"}

    try:
        os.makedirs(os.path.dirname(ARQ_CONFIG_PASTA), exist_ok=True)
        with open(ARQ_CONFIG_PASTA, "w", encoding="utf-8") as f:
            f.write(nova + "\n")
    except Exception as e:
        return {"erro": f"nao consegui gravar a configuracao: {e}"}

    saida = {"ok": True, "pasta": nova}
    if aviso:
        saida["aviso"] = aviso
    return saida


# compatibilidade: o resto do arquivo usa PASTA_BASE
PASTA_BASE = None  # resolvido em tempo de execucao por _pasta()


def _pasta() -> str:
    return pasta_base()

TAMANHO_TRECHO = 900      # caracteres por trecho
SOBREPOSICAO = 150        # quanto do fim repete no inicio do proximo
# Trecho menor que isto e descartado. Era 120 e isso estava ERRADO: um
# aviso, uma linha de comando ou uma nota curta tem 50 caracteres e e
# conteudo legitimo. O texto sumia e a tela dizia "sem texto util", o que
# fazia parecer PDF escaneado. 20 guarda o curto e ainda corta o lixo
# (numero de pagina solto, cabecalho vazio).
MIN_TRECHO = 20

# Palavras que NAO ajudam a achar nada. Esta lista foi escrita de novo
# depois de um teste real: a pergunta "quantos funcionarios posso ter" casava
# apenas com "ter" (verbo comum, presente em toda lei), e nao com
# "funcionarios" — porque "quantos" e "posso" nao estavam aqui e diluiam o
# peso. O mesmo com "pelo" em "como mando comando pro qlab pelo companion".
STOPWORDS = {
    # artigos, preposicoes, conjuncoes
    "a", "o", "as", "os", "um", "uma", "uns", "umas", "de", "do", "da",
    "dos", "das", "em", "no", "na", "nos", "nas", "por", "para", "com",
    "sem", "que", "e", "ou", "se", "ao", "aos", "pelo", "pela", "pelos",
    "pelas", "num", "numa", "ate", "entre", "sobre", "apos",
    # pronomes e possessivos
    "meu", "minha", "meus", "minhas", "seu", "sua", "seus", "suas",
    "ele", "ela", "isso", "isto", "aquilo", "esse", "essa", "este", "esta",
    # interrogativos (a pergunta nao e o assunto)
    "qual", "quais", "quanto", "quanta", "quantos", "quantas",
    "como", "quando", "onde", "porque", "quem",
    # verbos auxiliares e de uso geral
    "posso", "pode", "poderia", "devo", "deve", "tenho", "tem", "ter",
    "fazer", "faz", "feito", "ser", "sou", "era", "foi", "esta", "estao",
    "estou", "sao", "vou", "vai", "quero", "quer", "preciso", "precisa",
    "consigo", "consegue", "sei", "sabe",
    # ingles
    "the", "of", "and", "to", "in", "is", "it", "for", "on", "with",
    "this", "that", "what", "how", "when", "where", "why", "can", "do",
}


# --------------------------------------------------------------------------
# texto
# --------------------------------------------------------------------------

def _sem_acento(t: str) -> str:
    """'coração' e 'coracao' tem que casar na busca."""
    n = unicodedata.normalize("NFD", t)
    return "".join(c for c in n if unicodedata.category(c) != "Mn")


# A busca e por palavra, nao por sentido. Entao "funcionarios" nao acha o
# texto que diz "empregado", e "faturamento" nao acha "receita bruta".
# Este dicionario resolve o caso comum: cada variante vira a MESMA palavra
# canonica, tanto na hora de indexar quanto na hora de perguntar.
#
# Nao e magica: cobre o que aparece em manual, lei e documentacao tecnica.
# Fora daqui, palavra diferente continua nao achando palavra diferente.
SINONIMOS = {
    # trabalho e empresa
    "funcionario": "empregado", "funcionarios": "empregado",
    "empregada": "empregado", "empregadas": "empregado", "empregados": "empregado",
    "colaborador": "empregado", "colaboradores": "empregado",
    "faturamento": "receita", "faturamentos": "receita", "ganho": "receita",
    "ganhos": "receita", "rendimento": "receita", "rendimentos": "receita",
    "empresa": "empresa", "cnpj": "empresa", "firma": "empresa",
    "chefe": "gestor", "chefia": "gestor", "patrao": "gestor",
    # imposto e dinheiro
    "imposto": "tributo", "impostos": "tributo", "tributario": "tributo",
    "tributacao": "tributo", "taxa": "tributo", "taxas": "tributo",
    "guia": "das", "boleto": "das", "carnet": "das", "carnê": "das",
    "mensalidade": "das", "contribuicao": "das",
    "pagamento": "pagar", "pago": "pagar", "pagar": "pagar",
    "valor": "preco", "preco": "preco", "custa": "preco", "custo": "preco",
    "custos": "preco", "quanto": "preco",
    # lei e documento
    "lei": "legislacao", "leis": "legislacao", "norma": "legislacao",
    "normas": "legislacao", "regra": "legislacao", "regras": "legislacao",
    "resolucao": "legislacao", "estatuto": "legislacao",
    "direito": "direito", "direitos": "direito", "garantia": "direito",
    "prazo": "prazo", "prazos": "prazo", "limite": "limite", "limites": "limite",
    # dados e sistema
    "informacao": "dado", "informacoes": "dado", "dados": "dado",
    "privacidade": "dado", "lgpd": "dado",
    "aplicativo": "app", "aplicacao": "app", "aplicativos": "app",
    "programa": "app", "software": "app", "sistema": "app", "sistemas": "app",
    "arquivo": "arquivo", "arquivos": "arquivo", "documento": "arquivo",
    "documentos": "arquivo",
    "certificado": "certificado", "certificados": "certificado",
    "assinatura": "certificado", "assinar": "certificado",
    "erro": "erro", "erros": "erro", "falha": "erro", "problema": "erro",
    "problemas": "erro", "bug": "erro",
    "comando": "comando", "comandos": "comando", "instrucao": "comando",
    # audio, video e show
    "som": "audio", "audios": "audio", "musica": "audio", "musicas": "audio",
    "video": "video", "videos": "video", "imagem": "video",
    "mesa": "console", " mixer": "console", "mixer": "console",
    "microfone": "microfone", "microfones": "microfone", "mic": "microfone",
    "caixa": "alto-falante", "caixas": "alto-falante",
    "palco": "palco", "show": "show", "shows": "show", "apresentacao": "show",
    "iluminacao": "luz", "luzes": "luz", "luz": "luz",
}


def _canonizar(palavra: str) -> str:
    """Troca a variante pela palavra canonica, se estiver no dicionario."""
    return SINONIMOS.get(palavra, palavra)


def _palavras(texto: str) -> list[str]:
    """As palavras que importam, normalizadas e com sinonimo resolvido."""
    t = _sem_acento(texto.lower())
    todas = re.findall(r"[a-z0-9]{3,}", t)
    return [_canonizar(p) for p in todas if p not in STOPWORDS]


def _limpar(texto: str) -> str:
    """Tira lixo de extracao: linhas em branco repetidas, espaco duplo."""
    texto = texto.replace("\r\n", "\n").replace("\r", "\n")
    texto = re.sub(r"[ \t]+", " ", texto)
    texto = re.sub(r"\n{3,}", "\n\n", texto)
    return texto.strip()


# --------------------------------------------------------------------------
# extracao, por tipo de arquivo
# --------------------------------------------------------------------------

def _pdf_texto_embutido(caminho: str) -> str:
    """O texto que ja esta dentro do PDF, sem OCR."""
    try:
        import pypdf

        leitor = pypdf.PdfReader(caminho)
        partes = []
        for pag in leitor.pages:
            try:
                partes.append(pag.extract_text() or "")
            except Exception:
                continue
        texto = "\n".join(partes)
        if texto.strip():
            return texto
    except Exception:
        pass

    # pdfplumber e melhor com tabela
    try:
        import pdfplumber

        partes = []
        with pdfplumber.open(caminho) as pdf:
            for pag in pdf.pages:
                try:
                    partes.append(pag.extract_text() or "")
                except Exception:
                    continue
        return "\n".join(partes)
    except Exception:
        return ""


def _motivo_sem_texto() -> str:
    """
    Por que um arquivo nao rendeu texto. Antes era sempre "digitalizado?",
    o que culpava o PDF mesmo quando o problema era nao haver OCR na maquina.
    """
    try:
        import ocr

        if not ocr.estado().get("disponivel"):
            return (
                "PDF escaneado e nao ha OCR nesta maquina. "
                + ocr.descricao_motor()
            )
        return "PDF escaneado: o OCR rodou e nao reconheceu texto legivel"
    except Exception:
        return "sem texto util (escaneado, e o OCR nao esta disponivel)"


def extrair_pdf(caminho: str) -> str:
    """
    Texto de um PDF: primeiro o que ja esta dentro; se nao bastar, OCR.

    Duas coisas estavam erradas antes:

    1. Exigia MAIS DE 200 caracteres para aceitar o texto. Um documento de
       uma pagina com tres linhas era descartado como "sem texto util", e o
       usuario achava que era PDF escaneado quando nao era.

    2. Nao tentava OCR nenhum. PDF escaneado (foto de papel) nao tem texto
       dentro, so pixels — e ficava de fora para sempre.
    """
    texto = _pdf_texto_embutido(caminho)

    # texto suficiente: nao precisa de OCR, que e lento
    if len(texto.strip()) >= MIN_TRECHO * 3:
        return texto

    # pouco ou nenhum texto: tenta OCR
    try:
        import ocr

        r = ocr.extrair(caminho)
        if r.get("ok") and r.get("texto", "").strip():
            # junta: as vezes metade do PDF tem texto e metade e imagem
            if texto.strip():
                return texto + "\n" + r["texto"]
            return r["texto"]

        # OCR indisponivel ou nao reconheceu: devolve o que tinha, e o
        # indexador dira "sem texto util" com o motivo certo
        return texto
    except Exception:
        return texto


def extrair_docx(caminho: str) -> str:
    try:
        import docx

        d = docx.Document(caminho)
        return "\n".join(p.text for p in d.paragraphs)
    except Exception as e:
        return f"__ERRO__ {type(e).__name__}: {e}"


def extrair_texto(caminho: str) -> str:
    try:
        with open(caminho, encoding="utf-8", errors="replace") as f:
            return f.read()
    except Exception as e:
        return f"__ERRO__ {type(e).__name__}: {e}"


def extrair(caminho: str) -> str:
    ext = os.path.splitext(caminho)[1].lower()
    if ext == ".pdf":
        return extrair_pdf(caminho)
    if ext == ".docx":
        return extrair_docx(caminho)
    if ext in (".txt", ".md", ".csv", ".json"):
        return extrair_texto(caminho)
    return f"__ERRO__ formato nao suportado: {ext}"


# --------------------------------------------------------------------------
# quebrar em trechos
# --------------------------------------------------------------------------

def quebrar(texto: str, tamanho: int = TAMANHO_TRECHO) -> list[str]:
    """
    Corta o texto em trechos, tentando terminar em fim de paragrafo ou frase.

    Corte no meio da palavra estraga a busca: 'equipamen' nao casa com
    'equipamento'.
    """
    texto = _limpar(texto)
    if len(texto) <= tamanho:
        return [texto] if len(texto) >= MIN_TRECHO else []

    trechos = []
    inicio = 0
    while inicio < len(texto):
        fim = min(inicio + tamanho, len(texto))

        if fim < len(texto):
            # procura um bom ponto de corte nos ultimos 30% do trecho
            janela = texto[inicio + int(tamanho * 0.7) : fim]
            melhor = max(janela.rfind("\n\n"), janela.rfind(". "), janela.rfind("\n"))
            if melhor > 0:
                fim = inicio + int(tamanho * 0.7) + melhor + 1

        pedaco = texto[inicio:fim].strip()
        if len(pedaco) >= MIN_TRECHO:
            trechos.append(pedaco)

        proximo = fim - SOBREPOSICAO
        inicio = proximo if proximo > inicio else fim

    return trechos


# --------------------------------------------------------------------------
# banco
# --------------------------------------------------------------------------

def abrir_banco() -> sqlite3.Connection:
    os.makedirs(PASTA_DADOS, exist_ok=True)
    con = sqlite3.connect(BANCO)
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS documentos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            caminho TEXT NOT NULL,
            trechos INTEGER NOT NULL,
            bytes INTEGER NOT NULL,
            indexado_em TEXT NOT NULL,
            UNIQUE(caminho)
        );
        CREATE TABLE IF NOT EXISTS trechos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            documento_id INTEGER NOT NULL,
            ordem INTEGER NOT NULL,
            texto TEXT NOT NULL,
            palavras TEXT NOT NULL,
            FOREIGN KEY(documento_id) REFERENCES documentos(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_trechos_doc ON trechos(documento_id);
        """
    )
    return con


def indexar(recriar: bool = False) -> dict:
    """Le a pasta base e guarda tudo no banco."""
    pasta = _pasta()
    if not os.path.isdir(pasta):
        os.makedirs(pasta, exist_ok=True)
        return {
            "ok": False,
            "motivo": f"criei a pasta {pasta}. Coloque seus arquivos nela e rode de novo.",
        }

    con = abrir_banco()
    if recriar:
        con.execute("DELETE FROM trechos")
        con.execute("DELETE FROM documentos")
        con.commit()

    arquivos = []
    for raiz, dirs, nomes in os.walk(pasta):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for n in sorted(nomes):
            if n.startswith("."):
                continue
            if os.path.splitext(n)[1].lower() in (".pdf", ".txt", ".md", ".docx", ".csv", ".json"):
                arquivos.append(os.path.join(raiz, n))

    if not arquivos:
        con.close()
        return {
            "ok": False,
            "motivo": f"nenhum arquivo suportado em {pasta}. Aceito: PDF, TXT, MD, DOCX.",
        }

    relatorio = []
    for caminho in arquivos:
        nome = os.path.basename(caminho)
        texto = extrair(caminho)

        if texto.startswith("__ERRO__"):
            relatorio.append({"arquivo": nome, "ok": False, "motivo": texto[9:].strip()})
            continue

        pedacos = quebrar(texto)
        if not pedacos:
            relatorio.append(
                {"arquivo": nome, "ok": False, "motivo": _motivo_sem_texto()}
            )
            continue

        # substitui o que ja existia desse arquivo
        antigo = con.execute(
            "SELECT id FROM documentos WHERE caminho = ?", (caminho,)
        ).fetchone()
        if antigo:
            con.execute("DELETE FROM trechos WHERE documento_id = ?", (antigo[0],))
            con.execute("DELETE FROM documentos WHERE id = ?", (antigo[0],))

        cur = con.execute(
            "INSERT INTO documentos (nome, caminho, trechos, bytes, indexado_em) "
            "VALUES (?, ?, ?, ?, ?)",
            (nome, caminho, len(pedacos), os.path.getsize(caminho),
             time.strftime("%Y-%m-%d %H:%M")),
        )
        doc_id = cur.lastrowid

        for i, p in enumerate(pedacos):
            con.execute(
                "INSERT INTO trechos (documento_id, ordem, texto, palavras) VALUES (?,?,?,?)",
                (doc_id, i, p, " ".join(_palavras(p))),
            )

        relatorio.append({"arquivo": nome, "ok": True, "trechos": len(pedacos)})

    con.commit()
    con.close()

    ok = sum(1 for r in relatorio if r["ok"])
    return {
        "ok": ok > 0,
        "indexados": ok,
        "falharam": len(relatorio) - ok,
        "detalhe": relatorio,
        "pasta": _pasta(),
    }


# --------------------------------------------------------------------------
# busca
# --------------------------------------------------------------------------

def buscar(pergunta: str, quantos: int = 5) -> dict:
    """
    Acha os trechos mais parecidos com a pergunta.

    BM25 simplificado: palavra rara vale mais que palavra comum, e trecho
    curto que contem o termo vale mais que trecho longo. Da para explicar
    por que um trecho foi escolhido — diferente de vetor, que e caixa preta.
    """
    if not os.path.exists(BANCO):
        return {"ok": False, "motivo": "base vazia — rode --indexar primeiro", "cobertura": 0.0}

    termos = _palavras(pergunta)
    if not termos:
        return {"ok": False, "motivo": "pergunta sem palavra que sirva para busca", "cobertura": 0.0}
    terms_unicos = list(dict.fromkeys(termos))

    con = abrir_banco()
    linhas = con.execute(
        "SELECT t.id, t.texto, t.palavras, t.ordem, d.nome, d.caminho "
        "FROM trechos t JOIN documentos d ON d.id = t.documento_id"
    ).fetchall()
    con.close()

    if not linhas:
        return {"ok": False, "motivo": "base vazia — rode --indexar primeiro", "cobertura": 0.0}

    # frequencia de cada palavra nos trechos, para dar peso a palavra rara
    total = len(linhas)
    aparece_em = {}
    for _id, _t, palavras, _o, _n, _c in linhas:
        for p in set(palavras.split()):
            aparece_em[p] = aparece_em.get(p, 0) + 1

    # tamanho medio dos trechos, para o BM25 penalizar trecho muito longo
    media_len = sum(len(l[2].split()) for l in linhas) / max(total, 1)
    media_len = max(media_len, 1)

    pontuados = []
    for _id, texto, palavras, ordem, nome, caminho in linhas:
        lista = palavras.split()
        tam = max(len(lista), 1)
        pontos = 0.0
        acertos = []
        for termo in termos:
            freq = lista.count(termo)
            if freq == 0:
                continue
            # BM25
            idf = math.log(1 + (total - aparece_em.get(termo, 0) + 0.5) /
                           (aparece_em.get(termo, 0) + 0.5))
            k1, b = 1.5, 0.75
            pontos += idf * (freq * (k1 + 1)) / (freq + k1 * (1 - b + b * tam / media_len))
            acertos.append(termo)
        # O NOME DO ARQUIVO CONTA.
        #
        # Caso real: o OCR da "Lista Material EPAH FRESNO 2026" so pegou o
        # conteudo da tabela e perdeu o titulo. A pergunta "o que tem na
        # lista de material do Fresno" casava apenas "fresno" — as palavras
        # "lista" e "material" estavam SO no nome do arquivo. Cobertura 0,33,
        # abaixo do corte, e o agente respondia "a lista esta vazia" com o
        # documento ali, indexado.
        #
        # Nome de arquivo e informacao que eu ja tenho e estava jogando fora.
        # Ele entra com peso menor que o texto (0,6), para nao competir com
        # trecho de verdade, mas suficiente para dizer DO QUE o documento trata.
        do_nome = set(_palavras(nome))
        for termo in termos:
            if termo in do_nome and termo not in acertos:
                pontos += 0.6 * math.log(1 + total / 2)
                acertos.append(termo)

        if pontos > 0:
            pontuados.append({
                "pontos": round(pontos, 3),
                "arquivo": nome,
                "ordem": ordem,
                "casou": acertos,
                "texto": texto,
            })

    pontuados.sort(key=lambda x: x["pontos"], reverse=True)
    if not pontuados:
        return {
            "ok": False,
            "motivo": "nenhum trecho da base fala sobre isso",
            "pergunta": pergunta,
            "trechos": [],
            "cobertura": 0.0,
        }

    # COBERTURA: quantos dos termos da pergunta a base realmente cobre.
    #
    # Existe porque "achou alguma coisa" nao quer dizer "achou o que ele
    # perguntou". Antes, uma unica palavra em comum (as vezes so "preco")
    # fazia a base parecer suficiente e o nivel 3 nunca entrava — justo no
    # caso em que o material esta desatualizado e cobre o assunto por cima.
    achados = set()
    for t in pontuados[:quantos]:
        achados.update(t["casou"])

    cobertura = len([x for x in terms_unicos if x in achados]) / max(len(terms_unicos), 1)

    return {
        "ok": True,
        "pergunta": pergunta,
        "encontrados": len(pontuados),
        "trechos": _sem_arquivo_repetido(pontuados, quantos),
        "cobertura": round(cobertura, 2),
        "termos": terms_unicos,
        "faltou": [x for x in terms_unicos if x not in achados],
    }


def _sem_arquivo_repetido(pontuados: list[dict], quantos: int) -> list[dict]:
    """
    Devolve os melhores trechos sem deixar um arquivo ocupar todas as vagas.

    Isto existe porque o mesmo PDF entrou tres vezes na base (copias com
    nomes diferentes: manual.pdf, manual-1797947611.pdf...). A busca
    devolvia os tres trechos do MESMO documento e nenhum dos outros — o
    material que estava certo ficava invisivel.

    Regra: primeiro uma passada pegando o melhor de cada arquivo. Se ainda
    sobrarem vagas, completa com o restante na ordem de pontos.
    """
    escolhidos = []
    ja_usados = set()

    for t in pontuados:
        if len(escolhidos) >= quantos:
            break
        if t["arquivo"] in ja_usados:
            continue
        escolhidos.append(t)
        ja_usados.add(t["arquivo"])

    if len(escolhidos) < quantos:
        for t in pontuados:
            if len(escolhidos) >= quantos:
                break
            if t in escolhidos:
                continue
            escolhidos.append(t)

    return escolhidos[:quantos]


def estado() -> dict:
    """O que tem na base, sem buscar nada."""
    if not os.path.exists(BANCO):
        return {"ok": False, "motivo": "nada indexado", "pasta": _pasta()}
    con = abrir_banco()
    docs = con.execute(
        "SELECT nome, trechos, bytes, indexado_em FROM documentos ORDER BY nome"
    ).fetchall()
    con.close()
    return {
        "ok": True,
        "pasta": _pasta(),
        "documentos": [
            {"arquivo": d[0], "trechos": d[1], "kb": round(d[2] / 1024), "quando": d[3]}
            for d in docs
        ],
        "total_documentos": len(docs),
        "total_trechos": sum(d[1] for d in docs),
    }


# --------------------------------------------------------------------------

def main() -> None:
    ap = argparse.ArgumentParser(description="base de conhecimento do maestral")
    ap.add_argument("--indexar", action="store_true", help="le a pasta base e grava")
    ap.add_argument("--recriar", action="store_true", help="apaga o indice e refaz")
    ap.add_argument("--estado", action="store_true", help="o que ja esta indexado")
    ap.add_argument("--buscar", metavar="TEXTO", help="procura na base")
    ap.add_argument("--quantos", type=int, default=5)
    ap.add_argument(
        "--pasta",
        metavar="CAMINHO",
        help="onde fica (ou passa a ficar) o material; grava a escolha",
    )
    ap.add_argument("--onde", action="store_true", help="so mostra qual pasta esta em uso")
    args = ap.parse_args()

    if args.pasta:
        r = definir_pasta(args.pasta)
        if r.get("erro"):
            print(f"ERRO: {r['erro']}")
            return
        print(f"pasta da base agora: {r['pasta']}")
        print()
        print("O indice antigo continua valendo, mas aponta para os arquivos do")
        print("lugar antigo. Rode --indexar --recriar para indexar o conteudo novo.")
        return

    if args.onde:
        print(_pasta())
        return

    if args.indexar:
        r = indexar(recriar=args.recriar)
        print(json.dumps(r, ensure_ascii=False, indent=2))
    elif args.estado:
        print(json.dumps(estado(), ensure_ascii=False, indent=2))
    elif args.buscar:
        r = buscar(args.buscar, args.quantos)
        if not r.get("ok"):
            print(f"nada encontrado: {r.get('motivo')}")
            return
        print(f"{r['encontrados']} trecho(s) casaram. Os {len(r['trechos'])} melhores:\n")
        for t in r["trechos"]:
            print(f"--- {t['arquivo']} (trecho {t['ordem']}) pontos {t['pontos']}")
            print(f"    casou: {', '.join(t['casou'])}")
            print(t["texto"][:400].replace("\n", " "))
            print()
    else:
        ap.print_help()


if __name__ == "__main__":
    main()
