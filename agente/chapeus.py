#!/usr/bin/env python3
"""
chapeus.py — carrega os chapéus da pasta chapeus/.

Um chapéu é um arquivo .md nesta pasta, com cabeçalho entre ---:

    ---
    nome: Radar de Captura
    funcao: olhar e classificar
    modo: uma_rodada
    ferramentas: [listar_pasta, arquivos_grandes]
    ---

    <a instrução, em texto livre>

Criar um chapéu novo é criar um arquivo. Não precisa mexer em código.
Depois de criar ou editar um, reinicie o agente para ele carregar.

Se a pasta não existir, o agente cai nos chapéus embutidos (embutidos.py),
para nunca subir sem nenhum chapéu.
"""

import os
import re

# ferramentas que existem de verdade em ferramentas.py
FERRAMENTAS_VALIDAS = {
    "listar_pasta",
    "tamanho_das_pastas",
    "arquivos_grandes",
    "achar_duplicados",
    "buscar_por_nome",
    "consultar_quarentena",
    "propor_remocao",
    "candidatos",
    "pastas_permitidas",
}

MODOS_VALIDOS = {"uma_rodada", "ciclo"}

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "chapeus")


def _ler_cabecalho(texto: str) -> tuple[dict, str]:
    """Separa o cabeçalho --- do corpo. Devolve (campos, corpo)."""
    if not texto.startswith("---"):
        return {}, texto

    fim = texto.find("\n---", 3)
    if fim == -1:
        return {}, texto

    bloco = texto[3:fim].strip()
    corpo = texto[fim + 4 :].lstrip("\n")

    campos = {}
    for linha in bloco.splitlines():
        if ":" not in linha:
            continue
        chave, valor = linha.split(":", 1)
        campos[chave.strip()] = valor.strip()
    return campos, corpo


def _lista_ferramentas(valor: str) -> list[str]:
    """Aceita [a, b] ou a, b."""
    valor = valor.strip()
    if valor.startswith("[") and valor.endswith("]"):
        valor = valor[1:-1]
    return [x.strip() for x in valor.split(",") if x.strip()]


def carregar(pasta: str = PASTA) -> tuple[dict, list[str]]:
    """
    Lê todos os .md da pasta. Devolve ({nome: chapeu}, [avisos]).
    Chapéu inválido é ignorado com aviso — nunca derruba o agente.
    """
    avisos = []
    chapeus = {}

    if not os.path.isdir(pasta):
        return {}, [f"pasta de chapéus não existe: {pasta}"]

    for nome_arquivo in sorted(os.listdir(pasta)):
        if not nome_arquivo.endswith(".md"):
            continue
        caminho = os.path.join(pasta, nome_arquivo)
        try:
            with open(caminho, encoding="utf-8") as f:
                texto = f.read()
        except OSError as e:
            avisos.append(f"{nome_arquivo}: não consegui ler ({e})")
            continue

        campos, corpo = _ler_cabecalho(texto)

        nome = campos.get("nome", "").strip()
        if not nome:
            avisos.append(f"{nome_arquivo}: sem 'nome' no cabeçalho — ignorado")
            continue

        if not corpo.strip():
            avisos.append(f"{nome_arquivo}: sem instrução no corpo — ignorado")
            continue

        ferramentas = _lista_ferramentas(campos.get("ferramentas", ""))
        desconhecidas = [x for x in ferramentas if x not in FERRAMENTAS_VALIDAS]
        if desconhecidas:
            avisos.append(
                f"{nome_arquivo}: ferramenta(s) inexistente(s) {desconhecidas} — "
                f"removidas. Válidas: {sorted(FERRAMENTAS_VALIDAS)}"
            )
            ferramentas = [x for x in ferramentas if x in FERRAMENTAS_VALIDAS]

        modo = campos.get("modo", "uma_rodada").strip()
        if modo not in MODOS_VALIDOS:
            avisos.append(f"{nome_arquivo}: modo '{modo}' inválido — usando uma_rodada")
            modo = "uma_rodada"

        chapeus[nome] = {
            "funcao": campos.get("funcao", "").strip() or "(sem função declarada)",
            "instrucao": corpo.strip(),
            "ferramentas": ferramentas,
            "modo": modo,
            "arquivo": nome_arquivo,
        }

    return chapeus, avisos


# ---------------------------------------------------------------------------
# escolha do chapéu por palavra-chave
# ---------------------------------------------------------------------------


def _palavras() -> list[tuple[str, list[str]]]:
    return [
        (
            "radar de erros",
            [
                "erro",
                "falhou",
                "falha",
                "não funciona",
                "nao funciona",
                "quebrou",
                "não abre",
                "nao abre",
                "problema",
                "crash",
            ],
        ),
        (
            "Incubadora Criativa",
            [
                "alternativa",
                "opções",
                "opcoes",
                "caminhos",
                "ideias",
                "não sei o que fazer",
                "nao sei o que fazer",
                "e se",
            ],
        ),
        (
            "Núcleo Racional",
            [
                "devo",
                "vale a pena",
                "o que fazer",
                "decidir",
                "decido",
                "recomenda",
                "prioriza",
                # "posso apagar" saiu daqui: quem propos remocao e o Braco Motor.
                # O Núcleo decide sem tocar no disco; mandar "posso apagar" para
                # ele fazia o agente responder "posso" sem ter como propor nada.
            ],
        ),
        (
            "Arquivo Vivo",
            [
                "o que foi decidido",
                "histórico",
                "historico",
                "já fizemos",
                "ja fizemos",
                "registro",
                "quando foi",
            ],
        ),
        (
            "Braço Motor",
            [
                # tudo que termina em mover arquivo para a quarentena
                "posso apagar",
                "posso limpar",
                "pode apagar",
                "mover",
                "mova",
                "quarentena",
                "organizar downloads",
                "organizar a pasta downloads",
                "apagar",
                "apaga",
                "apague",
                "remover",
                "remova",
                "jogar fora",
                "jogue fora",
                "organizar os arquivos",
                "organizar a pasta",
                "limpar a pasta",
                "limpar os arquivos",
            ],
        ),
    ]


def escolher_chapeu(pedido: str, chapeus: dict | None = None) -> str:
    """Decide qual chapéu atende o pedido. Padrão: o primeiro da pasta."""
    texto = (pedido or "").lower()
    for chapeu, palavras in _palavras():
        for p in palavras:
            if p in texto:
                if chapeus and chapeu not in chapeus:
                    continue  # chapéu removido da pasta
                return chapeu
    if chapeus:
        # Radar primeiro, se existir; senão o primeiro em ordem alfabética
        if "Radar de Captura" in chapeus:
            return "Radar de Captura"
        return sorted(chapeus)[0]
    return "Radar de Captura"


# ---------------------------------------------------------------------------
# esquema das ferramentas para o Ollama
# ---------------------------------------------------------------------------

ESQUEMAS = {
    "listar_pasta": {
        "type": "function",
        "function": {
            "name": "listar_pasta",
            "description": "Lista os arquivos e pastas de um diretório, com tamanho e data.",
            "parameters": {
                "type": "object",
                "required": ["caminho"],
                "properties": {
                    "caminho": {"type": "string", "description": "Caminho da pasta"},
                    "profundidade": {
                        "type": "integer",
                        "description": "Quantos níveis descer (1 a 3). Padrão 1.",
                    },
                },
            },
        },
    },
    "arquivos_grandes": {
        "type": "function",
        "function": {
            "name": "arquivos_grandes",
            "description": "Encontra os maiores arquivos de uma pasta, acima de um tamanho mínimo em MB.",
            "parameters": {
                "type": "object",
                "required": ["caminho"],
                "properties": {
                    "caminho": {"type": "string", "description": "Caminho da pasta"},
                    "limite": {
                        "type": "integer",
                        "description": "Quantos arquivos devolver (1 a 50). Padrão 10.",
                    },
                    "tamanho_min_mb": {
                        "type": "integer",
                        "description": "Tamanho mínimo em MB. Padrão 50.",
                    },
                },
            },
        },
    },
    "tamanho_das_pastas": {
        "type": "function",
        "function": {
            "name": "tamanho_das_pastas",
            "description": (
                "Quanto uma pasta ocupa no total (campo total_legivel, com total_arquivos) "
                "e o detalhe por subpasta (campo pastas, que pode vir vazio quando os "
                "arquivos estão soltos na raiz). Para responder o tamanho da pasta, "
                "use SEMPRE total_legivel — nunca conclua pelo tamanho das subpastas."
            ),
            "parameters": {
                "type": "object",
                "required": ["caminho"],
                "properties": {"caminho": {"type": "string", "description": "Caminho da pasta"}},
            },
        },
    },
    "achar_duplicados": {
        "type": "function",
        "function": {
            "name": "achar_duplicados",
            "description": "Encontra arquivos idênticos (mesmo conteúdo) numa pasta.",
            "parameters": {
                "type": "object",
                "required": ["caminho"],
                "properties": {"caminho": {"type": "string", "description": "Caminho da pasta"}},
            },
        },
    },
    "buscar_por_nome": {
        "type": "function",
        "function": {
            "name": "buscar_por_nome",
            "description": "Procura arquivos cujo nome contenha um texto.",
            "parameters": {
                "type": "object",
                "required": ["caminho", "trecho"],
                "properties": {
                    "caminho": {"type": "string", "description": "Caminho da pasta"},
                    "trecho": {"type": "string", "description": "Parte do nome a procurar"},
                },
            },
        },
    },
    "consultar_quarentena": {
        "type": "function",
        "function": {
            "name": "consultar_quarentena",
            "description": "Lista o que esta na quarentena e quanto ocupa.",
            "parameters": {
                "type": "object",
                "properties": {
                    "caminho": {
                        "type": "string",
                        "description": "Opcional: filtra pelo arquivo de origem.",
                    }
                },
            },
        },
    },
    "pastas_permitidas": {
        "type": "function",
        "function": {
            "name": "pastas_permitidas",
            "description": (
                "Lista as pastas que existem nesta maquina e que o agente pode ler, "
                "com o nome exato. Use antes de chutar um caminho."
            ),
            "parameters": {"type": "object", "properties": {}},
        },
    },
    "candidatos": {
        "type": "function",
        "function": {
            "name": "candidatos",
            "description": (
                "Lista arquivos grandes de uma pasta que merecem uma decisao de remocao. "
                "Varredura de codigo, nao do modelo."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "pasta": {
                        "type": "string",
                        "description": "Pasta a varrer. Padrao: ~/Downloads",
                    },
                    "tamanho_min_mb": {
                        "type": "integer",
                        "description": "Tamanho minimo em MB. Padrao 100.",
                    },
                },
            },
        },
    },
    "propor_remocao": {
        "type": "function",
        "function": {
            "name": "propor_remocao",
            "description": (
                "Registra uma proposta de remocao para o usuario aprovar. "
                "NAO move nem apaga nada. Use quando o usuario pedir para apagar "
                "ou quando voce concluir que um arquivo nao serve mais."
            ),
            "parameters": {
                "type": "object",
                "required": ["caminho"],
                "properties": {
                    "caminho": {"type": "string", "description": "Caminho completo do arquivo"},
                    "motivo": {
                        "type": "string",
                        "description": "Por que este arquivo pode sair, em uma frase.",
                    },
                    "risco": {
                        "type": "string",
                        "description": (
                            "baixo = instalador, copia obvia; medio = parece descartavel; "
                            "alto = documento de trabalho, NAO recomende remover."
                        ),
                    },
                },
            },
        },
    },
}


def esquema_ferramentas(nomes: list[str]) -> list[dict]:
    """As definições das ferramentas pedidas, no formato do Ollama."""
    return [ESQUEMAS[n] for n in nomes if n in ESQUEMAS]


# carrega uma vez ao importar; o agente usa CHAPEUS
CHAPEUS, AVISOS = carregar()

if not CHAPEUS:
    # pasta ausente ou vazia: usa os embutidos para nunca subir sem chapéu
    from embutidos import CHAPEUS as _EMBUTIDOS

    CHAPEUS = _EMBUTIDOS
    AVISOS.append("usando os chapéus embutidos (a pasta chapeus/ não tem nenhum .md válido)")
