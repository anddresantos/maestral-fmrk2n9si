#!/usr/bin/env python3
"""
varredura.py — examina as pastas permitidas sozinho e guarda o retrato.

REGRA CENTRAL: esta varredura NÃO MOVE E NÃO APAGA NADA. Ela só olha e
anota. Quem move arquivo continua sendo a proposta + aprovação do usuário.

Por que ela existe: o usuário queria que a máquina se examinasse sem ele
pedir. O ganho vem de ele abrir o app e já encontrar o retrato pronto, sem
ter que lembrar de verificar.

O que ela levanta:
  • arquivos grandes (acima de um limite)
  • duplicatas exatas (mesmo SHA-256)
  • arquivos parados há muito tempo

Teto de tempo: a varredura para sozinha em LIMITE_SEGUNDOS e devolve o que
deu. Sem teto, uma pasta gigante travaria o agente.

Resultado gravado em ~/.maestral/varredura/ultimo.json

Uso:
    python3 varredura.py            # varre agora e grava
    python3 varredura.py --mostrar  # mostra o último resultado
"""

import hashlib
import json
import os
import time
import unicodedata

PASTA_ESTADO = os.path.expanduser("~/.maestral/varredura")
ARQUIVO = os.path.join(PASTA_ESTADO, "ultimo.json")

LIMITE_SEGUNDOS = 60          # teto: para sozinha
TAMANHO_GRANDE_MB = 300       # o que conta como arquivo grande

# Pastas de build e de codigo: nao sao arquivo do usuario e poluem a conta.
# Em 21/12 23h30 a varredura acusou o proprio maestral como "6 duplicatas,
# 29,8 MB": era o MESMO binario em tres pontos da arvore Rust (target/,
# bundle/, build/), ligados por hardlink — nao ocupavam 3x. Oferecer apagar
# aquilo com um botao seria oferecer quebrar o app.
PASTAS_IGNORADAS = {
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
DIAS_PARADO = 180             # o que conta como esquecido
TAMANHO_MIN_HASH_MB = 1       # abaixo disso nem perde tempo com hash
MAX_HASH = 200                # no máximo 200 arquivos com hash por varredura


def _legivel(n: int) -> str:
    for u in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or u == "TB":
            return f"{n} B" if u == "B" else f"{n:.1f} {u}"
        n /= 1024
    return f"{n} B"


def _pastas(ferramentas) -> list[str]:
    """As pastas permitidas que existem nesta máquina."""
    achadas = []
    for p in ferramentas.PASTAS_PERMITIDAS:
        caminho = os.path.expanduser(p)
        if os.path.isdir(caminho):
            achadas.append(caminho)
    return achadas


def _proibida(caminho: str, ferramentas) -> bool:
    real = os.path.realpath(caminho)
    for p in ferramentas.PASTAS_PROIBIDAS:
        pr = os.path.realpath(os.path.expanduser(p))
        if real == pr or real.startswith(pr + os.sep):
            return True
    return False


def _hash(caminho: str) -> str | None:
    h = hashlib.sha256()
    try:
        with open(caminho, "rb") as f:
            for bloco in iter(lambda: f.read(1024 * 1024), b""):
                h.update(bloco)
    except OSError:
        return None
    return h.hexdigest()


def varrer(ferramentas=None, limite_mb: int | None = None) -> dict:
    """
    Faz a varredura e devolve o retrato. Não altera nenhum arquivo do usuário.

    limite_mb define o que conta como arquivo grande. Sem ele usa o padrao
    (300 MB), que nao acha nada numa maquina comum — o usuario tem o direito
    de escolher 10, 50 ou 100 e ver o que existe de fato.
    """
    if ferramentas is None:
        import ferramentas as _f

        ferramentas = _f

    if limite_mb is None:
        limite_mb = TAMANHO_GRANDE_MB
    try:
        limite_mb = max(1, int(limite_mb))
    except (TypeError, ValueError):
        limite_mb = TAMANHO_GRANDE_MB

    inicio = time.time()
    pastas = _pastas(ferramentas)

    grandes = []
    por_tamanho: dict[int, list[dict]] = {}
    contados = 0
    parou_cedo = False

    for raiz in pastas:
        if parou_cedo:
            break

        for base, dirs, arquivos in os.walk(raiz):
            if time.time() - inicio > LIMITE_SEGUNDOS:
                parou_cedo = True
                break

            # não desce em pasta proibida
            dirs[:] = [
                d
                for d in dirs
                if not _proibida(os.path.join(base, d), ferramentas)
                and d not in PASTAS_IGNORADAS
                and not d.endswith(".app")
                and not os.path.islink(os.path.join(base, d))
            ]

            for nome in arquivos:
                if time.time() - inicio > LIMITE_SEGUNDOS:
                    parou_cedo = True
                    break

                caminho = os.path.join(base, nome)
                try:
                    if os.path.islink(caminho):
                        continue
                    st = os.stat(caminho)
                except OSError:
                    continue

                contados += 1
                tamanho = st.st_size
                dias = int((time.time() - st.st_mtime) / 86400)

                if tamanho >= limite_mb * 1024 * 1024:
                    grandes.append(
                        {
                            "caminho": caminho,
                            "nome": nome,
                            "bytes": tamanho,
                            "tamanho_legivel": _legivel(tamanho),
                            "dias_parado": dias,
                        }
                    )

                # candidato a duplicata: mesmo tamanho exato, tamanho mínimo
                if tamanho >= TAMANHO_MIN_HASH_MB * 1024 * 1024:
                    por_tamanho.setdefault(tamanho, []).append(
                        {"caminho": caminho, "nome": nome, "bytes": tamanho}
                    )

    # duplicatas: só entre arquivos de mesmo tamanho, confirmadas por hash
    duplicatas = []
    hasheados = 0
    for tamanho, lista in por_tamanho.items():
        if len(lista) < 2:
            continue
        if hasheados >= MAX_HASH or time.time() - inicio > LIMITE_SEGUNDOS * 1.5:
            parou_cedo = True
            break

        por_hash: dict[str, list[dict]] = {}
        for item in lista:
            if hasheados >= MAX_HASH:
                break
            d = _hash(item["caminho"])
            hasheados += 1
            if d:
                por_hash.setdefault(d, []).append(item)

        for digest, grupo in por_hash.items():
            if len(grupo) > 1:
                duplicatas.append(
                    {
                        "sha256": digest[:16],
                        "bytes": grupo[0]["bytes"],
                        "tamanho_legivel": _legivel(grupo[0]["bytes"]),
                        "quantidade": len(grupo),
                        "desperdicio_legivel": _legivel(grupo[0]["bytes"] * (len(grupo) - 1)),
                        "arquivos": [g["caminho"] for g in grupo],
                    }
                )

    grandes.sort(key=lambda a: a["bytes"], reverse=True)
    duplicatas.sort(key=lambda d: d["bytes"] * (d["quantidade"] - 1), reverse=True)

    desperdicio = sum(d["bytes"] * (d["quantidade"] - 1) for d in duplicatas)
    total_grande = sum(a["bytes"] for a in grandes)

    resultado = {
        "ok": True,
        "quando": time.strftime("%Y-%m-%d %H:%M"),
        "quando_ts": time.time(),
        "segundos": round(time.time() - inicio, 1),
        "parou_cedo": parou_cedo,
        "pastas": pastas,
        "arquivos_vistos": contados,
        "grandes": {
            "limite_mb": limite_mb,
            "quantidade": len(grandes),
            "total_legivel": _legivel(total_grande),
            "itens": grandes[:15],
        },
        "duplicatas": {
            "quantidade": len(duplicatas),
            "desperdicio_legivel": _legivel(desperdicio),
            "itens": duplicatas[:10],
        },
        "regra": "só leitura. Nada foi movido nem apagado.",
    }

    _gravar(resultado)
    return resultado


def _gravar(resultado: dict) -> None:
    try:
        os.makedirs(PASTA_ESTADO, exist_ok=True)
        with open(ARQUIVO, "w", encoding="utf-8") as f:
            json.dump(resultado, f, ensure_ascii=False, indent=2)
    except OSError:
        pass  # não conseguir gravar não invalida a varredura


def ultima() -> dict:
    """O último retrato gravado, sem varrer de novo."""
    if not os.path.exists(ARQUIVO):
        return {
            "ok": False,
            "motivo": "nenhuma varredura feita ainda",
            "regra": "só leitura.",
        }
    try:
        with open(ARQUIVO, encoding="utf-8") as f:
            dados = json.load(f)
        dados["idade_min"] = int((time.time() - dados.get("quando_ts", 0)) / 60)
        return dados
    except (OSError, json.JSONDecodeError) as e:
        return {"ok": False, "motivo": f"não consegui ler o último resultado: {e}"}


def main() -> None:
    if "--mostrar" in __import__("sys").argv:
        print(json.dumps(ultima(), ensure_ascii=False, indent=2))
        return
    r = varrer()
    print(json.dumps({k: r[k] for k in ("quando", "segundos", "arquivos_vistos", "parou_cedo")}, ensure_ascii=False, indent=2))
    print(f"grandes: {r['grandes']['quantidade']} ({r['grandes']['total_legivel']})")
    print(f"duplicatas: {r['duplicatas']['quantidade']} (desperdício {r['duplicatas']['desperdicio_legivel']})")
    print(f"gravado em {ARQUIVO}")


if __name__ == "__main__":
    main()
