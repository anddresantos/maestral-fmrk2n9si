#!/usr/bin/env python3
"""
ferramentas.py — ferramentas de LEITURA do agente maestral.

Só leem. Não movem, não apagam, não escrevem nada. A regra de pasta permitida
é aplicada AQUI, no código, não no prompt do modelo: se o modelo pedir caminho
fora da lista, a ferramenta recusa e ele não tem como contornar.

Cada ferramenta devolve um dicionário pronto para virar JSON.
"""

import hashlib
import os
import time
from collections import defaultdict

# ---------------------------------------------------------------------------
# Pastas que o agente PODE tocar. Ajuste aqui se quiser mudar.
# expanduser resolve ~ para a pasta do usuário de quem roda.
# ---------------------------------------------------------------------------
PASTAS_PERMITIDAS = [
    os.path.expanduser("~/Downloads"),
    os.path.expanduser("~/Desktop"),
    os.path.expanduser("~/Documents"),
    os.path.expanduser("~/Pictures"),
    os.path.expanduser("~/Movies"),
    os.path.expanduser("~/Music"),
]

# Recusadas SEMPRE, mesmo que estejam dentro de uma pasta permitida.
# Pastas de build e de codigo: nao sao arquivo do usuario. A varredura
# tambem ignora estas (varredura.PASTAS_IGNORADAS) — mesma ideia nos dois
# lugares, senao a tela mostra coisa que a varredura nao mostra.
PASTAS_IGNORADAS_BUILD = {
    "target",
    "node_modules",
    ".git",
    "dist",
    "build",
    ".next",
    "vendor",
    "Pods",
    "__pycache__",
    ".venv",
    "venv",
}

PASTAS_PROIBIDAS = [
    os.path.expanduser("~/Library"),
    os.path.expanduser("~/.ssh"),
    os.path.expanduser("~/.aws"),
    os.path.expanduser("~/.config"),
    os.path.expanduser("~/.gnupg"),
    os.path.expanduser("~/maestral-backend"),
    os.path.expanduser("~/.maestral"),
    # a quarentena nao entra em varredura: o que ja esta guardado nao deve
    # aparecer como candidato a limpeza
    os.path.expanduser("~/Downloads/quarentena"),
    "/System",
    "/Library",
    "/Applications",
    "/private",
    "/usr",
    "/bin",
    "/sbin",
    "/etc",
]


def _legivel(nbytes: int) -> str:
    """1234567 -> '1,2 MB'. O modelo repete o que recebe; se receber bytes crus,
    repete bytes crus. Formatar aqui resolve na origem."""
    if nbytes is None:
        return "0 B"
    valor = float(nbytes)
    for unidade in ("B", "KB", "MB", "GB", "TB"):
        if valor < 1024 or unidade == "TB":
            if unidade == "B":
                return f"{int(valor)} B"
            return f"{valor:.1f} {unidade}".replace(".", ",")
        valor /= 1024
    return f"{valor:.1f} TB"


class CaminhoRecusado(Exception):
    """Caminho fora da lista permitida ou dentro da lista proibida."""


def _poda(raiz: str, dirs: list) -> list:
    """Filtra as subpastas de uma varredura: ocultas, pacotes do macOS e protegidas."""
    mantidas = []
    for d in dirs:
        if d.startswith(".") or d.endswith(".app"):
            continue
        completo = os.path.join(raiz, d)
        protegida = False
        for proibida in PASTAS_PROIBIDAS:
            pr = os.path.realpath(os.path.expanduser(proibida))
            cr = os.path.realpath(completo)
            if cr == pr or cr.startswith(pr + os.sep):
                protegida = True
                break
        if not protegida:
            mantidas.append(d)
    return mantidas


def _normalizar(caminho: str) -> str:
    """Resolve ~, .., links simbólicos. Devolve caminho absoluto real.

    Caminho relativo ("Downloads") resolve contra a pasta do usuario, NAO
    contra o diretorio do processo. O agente roda de ~/Downloads/1-agente/,
    entao abspath("Downloads") virava ~/Downloads/1-agente/Downloads — que
    nao existe, e o usuario via "nao achei nada" num lugar que ele nunca pediu.
    """
    if not caminho:
        raise CaminhoRecusado("caminho vazio")

    texto = str(caminho).strip()
    # o modelo as vezes devolve aspas em volta do caminho
    if len(texto) >= 2 and texto[0] == texto[-1] and texto[0] in "\"'":
        texto = texto[1:-1].strip()

    if texto.startswith("~"):
        alvo = os.path.expanduser(texto)
    elif texto.startswith("/"):
        # "/Downloads" NAO e a raiz do disco: o modelo escreve assim querendo
        # dizer a pasta de mesmo nome na home. Em 21/12 23:04 o Radar recebeu
        # "/Downloads", recusou como inexistente, e o usuario ficou sem retrato.
        # Se o caminho absoluto nao existe e o primeiro trecho e uma pasta
        # permitida da home, resolve contra a home.
        candidato_home = os.path.join(
            os.path.expanduser("~"), texto.lstrip("/")
        )
        if os.path.exists(texto):
            alvo = texto
        elif os.path.exists(candidato_home):
            alvo = candidato_home
        else:
            alvo = texto
    else:
        # relativo: procura na home, nao no cwd do processo
        alvo = os.path.join(os.path.expanduser("~"), texto)

    absoluto = os.path.abspath(alvo)
    # realpath resolve symlink — senão um link dentro de ~/Downloads poderia
    # apontar para ~/Library e burlar a regra.
    return os.path.realpath(absoluto)


def validar(caminho: str) -> str:
    """Devolve o caminho normalizado ou levanta CaminhoRecusado."""
    alvo = _normalizar(caminho)

    for proibida in PASTAS_PROIBIDAS:
        p = os.path.realpath(os.path.expanduser(proibida))
        if alvo == p or alvo.startswith(p + os.sep):
            raise CaminhoRecusado(f"pasta protegida: {alvo}")

    for permitida in PASTAS_PERMITIDAS:
        p = os.path.realpath(os.path.expanduser(permitida))
        if alvo == p or alvo.startswith(p + os.sep):
            return alvo

    # lista REAL, calculada agora: o modelo inventava "Arquivos" e "Vídeos"
    existentes = [
        os.path.basename(os.path.expanduser(x))
        for x in PASTAS_PERMITIDAS
        if os.path.isdir(os.path.expanduser(x))
    ]
    raise CaminhoRecusado(
        f"caminho nao permitido: {alvo}. "
        f"Pastas que existem nesta maquina: {', '.join(existentes)}"
    )


def pastas_permitidas() -> dict:
    """
    Quais pastas o agente pode ler NESTA maquina, com o nome exato.

    Existe porque o 8B inventava nomes ("Arquivos", "Vídeos") quando pedia
    para listar as permitidas. Devolver do disco evita a adivinhacao.
    """
    existentes = []
    for p in PASTAS_PERMITIDAS:
        caminho = os.path.expanduser(p)
        if os.path.isdir(caminho):
            existentes.append({"nome": os.path.basename(caminho), "caminho": caminho})
    return {
        "quantidade": len(existentes),
        "pastas": existentes,
        "observacao": "So estas. Qualquer outro caminho e recusado.",
    }


def _tamanho(caminho: str) -> int:
    try:
        return os.path.getsize(caminho)
    except OSError:
        return 0


def _tipo(nome: str) -> str:
    ext = os.path.splitext(nome)[1].lower()
    mapa = {
        "video": {".mp4", ".mov", ".mkv", ".avi", ".m4v", ".wmv", ".webm"},
        "imagem": {".jpg", ".jpeg", ".png", ".gif", ".heic", ".webp", ".tiff", ".bmp"},
        "audio": {".mp3", ".wav", ".aiff", ".flac", ".m4a", ".aac", ".ogg"},
        "documento": {".pdf", ".doc", ".docx", ".txt", ".rtf", ".pages", ".odt", ".md"},
        "planilha": {".xls", ".xlsx", ".csv", ".numbers", ".ods"},
        "apresentacao": {".ppt", ".pptx", ".key", ".odp"},
        "codigo": {".js", ".ts", ".tsx", ".jsx", ".py", ".go", ".rs", ".java", ".css", ".html", ".json", ".sh"},
        "compactado": {".zip", ".rar", ".7z", ".tar", ".gz", ".dmg", ".pkg"},
        "instalador": {".dmg", ".pkg", ".iso"},
    }
    for tipo, exts in mapa.items():
        if ext in exts:
            return tipo
    return "outro"


# ---------------------------------------------------------------------------
# Ferramentas
# ---------------------------------------------------------------------------

def listar_pasta(caminho: str, profundidade: int = 1) -> dict:
    """
    Lista o conteúdo de uma pasta.

    Duas contas diferentes, de proposito: `quantidade` e `bytes_total` sao a
    pasta INTEIRA, em qualquer nivel; `itens` traz so os primeiros 500, que e
    o que cabe numa resposta. Antes a contagem parava junto com a lista: em
    21/12 23:10 o Radar disse "0 arquivos" para uma pasta com 4.014.
    """
    alvo = validar(caminho)
    if not os.path.isdir(alvo):
        return {"erro": f"'{alvo}' não é uma pasta."}

    profundidade = max(1, min(int(profundidade or 1), 3))
    itens: list[dict] = []
    total_bytes = 0
    total_arquivos = 0
    base_nivel = alvo.count(os.sep)

    for raiz, dirs, arquivos in os.walk(alvo):
        # Percorre a arvore inteira. O parametro `profundidade` ficou so por
        # compatibilidade: limitar por nivel deixava a lista VAZIA quando a
        # pasta so tem subpastas na raiz, que e o caso de Downloads no Mac.
        dirs[:] = _poda(raiz, dirs)

        for nome in sorted(arquivos):
            if nome.startswith("."):
                continue
            completo = os.path.join(raiz, nome)
            try:
                st = os.stat(completo)
            except OSError:
                continue
            total_bytes += st.st_size
            total_arquivos += 1
            if len(itens) >= 500:
                continue          # segue contando, para de acumular
            itens.append({
                "nome": os.path.relpath(completo, alvo).replace(os.sep, "/"),
                "bytes": st.st_size,
                "tipo": _tipo(nome),
                "modificado": time.strftime("%Y-%m-%d", time.localtime(st.st_mtime)),
            })

    return {
        "caminho": alvo,
        "quantidade": total_arquivos,
        "bytes_total": total_bytes,
        "bytes_total_legivel": _legivel(total_bytes),
        "truncado": total_arquivos > len(itens),
        "itens": [
            {**i, "tamanho_legivel": _legivel(i["bytes"])} for i in itens
        ],
    }


def tamanho_das_pastas(caminho: str, profundidade: int = 1) -> dict:
    """Tamanho de cada subpasta direta, do maior para o menor."""
    alvo = validar(caminho)
    if not os.path.isdir(alvo):
        return {"erro": f"'{alvo}' não é uma pasta."}

    # Sempre a arvore INTEIRA. Antes isto limitava a profundidade a 2 niveis:
    # em 21/12 23:10 a ferramenta respondeu "178 arquivos, 2,9 MB" para uma
    # pasta com 4.014 arquivos e 1,2 GB — os demais niveis simplesmente nao
    # eram percorridos, e o modelo repetia o numero errado com confianca.
    # Listar por subpasta e so o rotulo; o tamanho tem que ser real.
    resultado = []

    for entrada in sorted(os.listdir(alvo)):
        sub = os.path.join(alvo, entrada)
        if not os.path.isdir(sub) or entrada.startswith(".") or entrada.endswith(".app"):
            continue
        total = 0
        qtd = 0
        for raiz, dirs, arquivos in os.walk(sub):
            dirs[:] = _poda(raiz, dirs)
            for nome in arquivos:
                if nome.startswith("."):
                    continue
                total += _tamanho(os.path.join(raiz, nome))
                qtd += 1
        resultado.append({
            "pasta": entrada,
            "bytes": total,
            "tamanho_legivel": _legivel(total),
            "arquivos": qtd,
        })

    resultado.sort(key=lambda x: x["bytes"], reverse=True)

    soltos = 0
    for entrada in os.listdir(alvo):
        completo = os.path.join(alvo, entrada)
        if os.path.isfile(completo) and not entrada.startswith("."):
            soltos += _tamanho(completo)

    # total da pasta: sem este campo o modelo lia a lista de subpastas
    # vazia e respondia "0 bytes" para uma pasta cheia de arquivos soltos.
    total_geral = soltos + sum(x["bytes"] for x in resultado)
    total_arquivos = sum(x["arquivos"] for x in resultado) + sum(
        1
        for e in os.listdir(alvo)
        if os.path.isfile(os.path.join(alvo, e)) and not e.startswith(".")
    )

    # Transparencia: o Finder conta outra coisa e o usuario acha que erramos.
    # Em 21/12 23:18 o Finder mostrava 49 itens e 1,17 GB; aqui deu 4005 e
    # 833 MB. As duas certas: o Finder conta itens da raiz e o tamanho OCUPADO
    # (bloco de 4 KB por arquivo), e esta conta pula oculto e dentro de .app.
    fora = _contar_fora(alvo)

    return {
        "caminho": alvo,
        "total_bytes": total_geral,
        "total_legivel": _legivel(total_geral),
        "total_arquivos": total_arquivos,
        "fora_da_conta": fora,
        "pastas": resultado,
        "arquivos_soltos_bytes": soltos,
        "arquivos_soltos_legivel": _legivel(soltos),
    }


def _contar_fora(alvo: str) -> dict:
    """Quantos arquivos existem que a conta NAO inclui, e por que."""
    ocultos = 0
    dentro_de_app = 0
    for raiz, dirs, arquivos in os.walk(alvo):
        for d in list(dirs):
            if d.endswith(".app"):
                pacote = os.path.join(raiz, d)
                for _r, _d, arqs in os.walk(pacote):
                    dentro_de_app += len(arqs)
                dirs.remove(d)
        for nome in arquivos:
            if nome.startswith("."):
                ocultos += 1
    return {
        "ocultos": ocultos,
        "dentro_de_arquivo_app": dentro_de_app,
        "total": ocultos + dentro_de_app,
    }


def arquivos_grandes(caminho: str, limite: int = 10, tamanho_min_mb: int = 50) -> dict:
    """Os maiores arquivos, acima de um tamanho mínimo."""
    alvo = validar(caminho)
    if not os.path.isdir(alvo):
        return {"erro": f"'{alvo}' não é uma pasta."}

    limite = max(1, min(int(limite or 10), 50))
    minimo = max(1, int(tamanho_min_mb or 50)) * 1024 * 1024

    maiores = []
    for raiz, dirs, arquivos in os.walk(alvo):
        dirs[:] = _poda(raiz, dirs)
        for nome in arquivos:
            if nome.startswith("."):
                continue
            completo = os.path.join(raiz, nome)
            try:
                st = os.stat(completo)
            except OSError:
                continue
            if st.st_size >= minimo:
                maiores.append({
                    "caminho": os.path.relpath(completo, alvo).replace(os.sep, "/"),
                    "bytes": st.st_size,
                    "tipo": _tipo(nome),
                    "modificado": time.strftime("%Y-%m-%d", time.localtime(st.st_mtime)),
                })

    maiores.sort(key=lambda x: x["bytes"], reverse=True)
    recortado = maiores[:limite]

    total_maiores = sum(x["bytes"] for x in maiores)
    return {
        "caminho": alvo,
        "encontrados": len(maiores),
        "bytes_total": total_maiores,
        "bytes_total_legivel": _legivel(total_maiores),
        "maiores": [
            {**x, "tamanho_legivel": _legivel(x["bytes"])} for x in recortado
        ],
    }


def _hash_arquivo(caminho: str, limite_bytes: int = 200 * 1024 * 1024) -> str:
    """sha256 do arquivo. Acima do limite, usa começo+fim (rápido e suficiente)."""
    h = hashlib.sha256()
    tamanho = _tamanho(caminho)
    try:
        with open(caminho, "rb") as f:
            if tamanho <= limite_bytes:
                for bloco in iter(lambda: f.read(1024 * 1024), b""):
                    h.update(bloco)
            else:
                h.update(f.read(2 * 1024 * 1024))
                f.seek(-2 * 1024 * 1024, os.SEEK_END)
                h.update(f.read(2 * 1024 * 1024))
                h.update(str(tamanho).encode())
    except OSError:
        return ""
    return h.hexdigest()


def achar_duplicados(caminho: str, tamanho_min_mb: int = 1, limite: int = 20) -> dict:
    """Arquivos idênticos (mesmo tamanho + mesmo hash)."""
    alvo = validar(caminho)
    if not os.path.isdir(alvo):
        return {"erro": f"'{alvo}' não é uma pasta."}

    minimo = max(1, int(tamanho_min_mb or 1)) * 1024 * 1024
    limite = max(1, min(int(limite or 20), 50))

    # 1ª passada: agrupa por tamanho (barato). Só o que repete vai para o hash.
    por_tamanho = defaultdict(list)
    for raiz, dirs, arquivos in os.walk(alvo):
        dirs[:] = _poda(raiz, dirs)
        for nome in arquivos:
            if nome.startswith("."):
                continue
            completo = os.path.join(raiz, nome)
            t = _tamanho(completo)
            if t >= minimo:
                por_tamanho[t].append(completo)

    candidatos = [lista for lista in por_tamanho.values() if len(lista) > 1]

    # 2ª passada: hash só dos candidatos.
    grupos = []
    for lista in candidatos:
        por_hash = defaultdict(list)
        for arquivo in lista:
            h = _hash_arquivo(arquivo)
            if h:
                por_hash[h].append(arquivo)
        for h, iguais in por_hash.items():
            if len(iguais) > 1:
                cada = _tamanho(iguais[0])
                grupos.append({
                    "hash": h[:16],
                    "bytes_cada": cada,
                    "tamanho_legivel": _legivel(cada),
                    "quantidade": len(iguais),
                    "desperdicio_bytes": cada * (len(iguais) - 1),
                    "desperdicio_legivel": _legivel(cada * (len(iguais) - 1)),
                    "arquivos": [os.path.relpath(x, alvo) for x in iguais],
                })

    grupos.sort(key=lambda g: g["desperdicio_bytes"], reverse=True)
    recortado = grupos[:limite]
    desperdicio = sum(g["desperdicio_bytes"] for g in grupos)

    return {
        "caminho": alvo,
        "grupos_encontrados": len(grupos),
        "desperdicio_total_bytes": desperdicio,
        "desperdicio_total_legivel": _legivel(desperdicio),
        "grupos": recortado,
    }


def buscar_por_nome(caminho: str, termo: str, limite: int = 50) -> dict:
    """Procura arquivos cujo nome contenha o termo."""
    alvo = validar(caminho)
    if not os.path.isdir(alvo):
        return {"erro": f"'{alvo}' não é uma pasta."}
    if not termo or len(termo.strip()) < 2:
        return {"erro": "termo muito curto (mínimo 2 caracteres)."}

    termo_min = termo.strip().lower()
    limite = max(1, min(int(limite or 50), 200))

    achados = []
    for raiz, dirs, arquivos in os.walk(alvo):
        dirs[:] = _poda(raiz, dirs)
        for nome in arquivos:
            if termo_min in nome.lower():
                completo = os.path.join(raiz, nome)
                try:
                    st = os.stat(completo)
                except OSError:
                    continue
                achados.append({
                    "caminho": os.path.relpath(completo, alvo).replace(os.sep, "/"),
                    "bytes": st.st_size,
                    "tamanho_legivel": _legivel(st.st_size),
                    "modificado": time.strftime("%Y-%m-%d", time.localtime(st.st_mtime)),
                })
                if len(achados) >= limite:
                    break
        if len(achados) >= limite:
            break

    return {"caminho": alvo, "termo": termo, "quantidade": len(achados), "achados": achados}


def consultar_quarentena(caminho: str = "") -> dict:
    """O que esta na quarentena agora, e quanto ocupa."""
    try:
        import quarentena as q
    except ImportError as e:
        return {"disponivel": False, "motivo": f"quarentena indisponivel: {e}", "itens": []}

    try:
        dados = q.listar()
    except Exception as e:
        return {"disponivel": False, "motivo": f"falha ao ler a quarentena: {e}", "itens": []}

    itens = dados.get("itens", [])
    if caminho:
        alvo = os.path.abspath(os.path.expanduser(caminho))
        itens = [
            i for i in itens
            if i.get("origem") and os.path.abspath(i["origem"]) == alvo
        ]

    return {
        "disponivel": True,
        "quantidade": len(itens),
        "total_legivel": dados.get("total_legivel"),
        "itens": itens,
        "regra": "nada aqui foi apagado. Todo item pode ser restaurado ao lugar original.",
    }


def candidatos(pasta: str = "", tamanho_min_mb: int = 100, limite: int = 15) -> dict:
    """
    Lista deterministica de arquivos que merecem uma decisao de remocao.

    Nao passa pelo modelo: e uma varredura de codigo. O modelo decide mal
    (em 21/12 inventou "nao posso apagar arquivos fora das pastas permitidas"
    para um arquivo dentro de Downloads), entao a lista que o usuario ve na
    tela nao depende dele.

    Criterio: arquivo acima de tamanho_min_mb, mais novo primeiro, so em
    pasta permitida e fora das proibidas.
    """
    raiz = pasta or os.path.expanduser("~/Downloads")
    try:
        alvo = validar(raiz)
    except CaminhoRecusado as e:
        return {"erro": str(e)}

    if not os.path.isdir(alvo):
        return {"erro": f"não é uma pasta: {alvo}"}

    minimo = max(1, tamanho_min_mb) * 1024 * 1024
    achados = []

    for base, dirs, arquivos in os.walk(alvo):
        # nao desce em pasta proibida (a lista vive aqui, nao no quarentena.py)
        mantidas = []
        for d in dirs:
            filho = os.path.join(base, d)
            real = os.path.realpath(filho)
            bloqueada = False
            for proibida in PASTAS_PROIBIDAS:
                pr = os.path.realpath(os.path.expanduser(proibida))
                if real == pr or real.startswith(pr + os.sep):
                    bloqueada = True
                    break
            if (
                not bloqueada
                and d not in PASTAS_IGNORADAS_BUILD
                and not d.endswith(".app")
                and not os.path.islink(filho)
            ):
                mantidas.append(d)
        dirs[:] = mantidas
        for nome in arquivos:
            caminho = os.path.join(base, nome)
            try:
                if os.path.islink(caminho):
                    continue
                tamanho = os.path.getsize(caminho)
                if tamanho < minimo:
                    continue
                stat = os.stat(caminho)
            except OSError:
                continue

            achados.append(
                {
                    "caminho": caminho,
                    "nome": nome,
                    "bytes": tamanho,
                    "tamanho_legivel": _legivel(tamanho),
                    "modificado_em": time.strftime("%Y-%m-%d", time.localtime(stat.st_mtime)),
                    "dias_parado": int((time.time() - stat.st_mtime) / 86400),
                    "tipo": _tipo(nome),
                }
            )

    achados.sort(key=lambda a: a["bytes"], reverse=True)

    return {
        "pasta": alvo,
        "minimo_mb": tamanho_min_mb,
        "quantidade": len(achados[:limite]),
        "total_na_pasta": len(achados),
        "bytes_total": sum(a["bytes"] for a in achados),
        "total_legivel": _legivel(sum(a["bytes"] for a in achados)),
        "candidatos": achados[:limite],
        "origem": "varredura de codigo, sem modelo de IA",
    }


def propor_remocao(caminho: str, motivo: str = "", risco: str = "medio") -> dict:
    """
    Registra uma PROPOSTA de remocao. NAO move nada.

    Esta e a unica ferramenta de escrita do agente, e mesmo ela nao escreve
    no disco do usuario: so cria um arquivo de proposta em ~/.maestral/propostas/.
    Quem move o arquivo e o usuario, aprovando na tela.
    """
    try:
        import propostas
    except ImportError as e:
        return {"ok": False, "erro": f"fila de propostas indisponivel: {e}"}

    resultado = propostas.nova(caminho, motivo, risco)
    if "erro" in resultado:
        return resultado

    resultado["aviso"] = (
        "Nada foi movido. Esta proposta aparece na aba Arquivos esperando aprovacao. "
        "Voce ainda pode recusar."
    )
    return resultado


# Mapa nome -> função, usado pelo agente.
FERRAMENTAS_LEITURA = {
    "listar_pasta": listar_pasta,
    "tamanho_das_pastas": tamanho_das_pastas,
    "arquivos_grandes": arquivos_grandes,
    "achar_duplicados": achar_duplicados,
    "buscar_por_nome": buscar_por_nome,
    "consultar_quarentena": consultar_quarentena,
    "candidatos": candidatos,
    "pastas_permitidas": pastas_permitidas,
}


# Escrita: registra proposta, nunca mexe no disco do usuario.
# Separada de proposito: so o chapeu Braco Motor recebe esta.
FERRAMENTAS_PROPOSTA = {
    "propor_remocao": propor_remocao,
}


# ---------------------------------------------------------------------------
# Execução segura: o agente nunca recebe exceção, recebe um dicionário.
# Assim o modelo lê "caminho recusado" e pode reagir, em vez de o processo cair.
# ---------------------------------------------------------------------------

def executar(nome: str, argumentos: dict) -> dict:
    """Executa uma ferramenta pelo nome. Sempre devolve dict."""
    funcao = FERRAMENTAS_LEITURA.get(nome) or FERRAMENTAS_PROPOSTA.get(nome)
    if funcao is None:
        return {"erro": f"ferramenta desconhecida: {nome}"}

    if not isinstance(argumentos, dict):
        return {"erro": "argumentos devem ser um objeto"}

    try:
        return funcao(**argumentos)
    except CaminhoRecusado as e:
        # recusa de pasta: o modelo precisa saber, e o usuário também
        return {"recusado": True, "motivo": str(e)}
    except TypeError as e:
        return {"erro": f"argumentos inválidos para {nome}: {e}"}
    except OSError as e:
        return {"erro": f"falha ao acessar o disco: {e}"}
    except Exception as e:
        # qualquer surpresa vira erro legível, não queda
        return {"erro": f"falha inesperada em {nome}: {type(e).__name__}: {e}"}
