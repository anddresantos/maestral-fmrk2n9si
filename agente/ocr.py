#!/usr/bin/env python3
"""
ocr.py — tira texto de PDF escaneado (foto de papel) e de imagem.

POR QUE EXISTE: o indexador só lê o texto que já está dentro do PDF. Um
documento escaneado é uma foto: não tem texto, tem pixels. Ele entrava como
"sem texto util" e o usuário achava que a base estava quebrada.

COMO RESOLVE NO MAC, SEM INSTALAR NADA:
  O macOS já tem OCR embutido — é o framework Vision, o mesmo motor que o
  Preview usa quando você seleciona texto dentro de uma foto. Ele roda
  offline, de graça, e entende português.

  O problema é chamar isso do Python: não existe binding pronto. Então este
  módulo escreve um programa Swift pequeno, compila UMA vez com o swiftc
  (que vem com as Ferramentas de Linha de Comando do Xcode) e guarda o
  binário em ~/.maestral/ocr-vision.

  Esse mesmo binário faz as duas metades que faltavam:
    1. PDF -> imagem de cada página (PDFKit)
    2. imagem -> texto (Vision)
  Assim o Mac não precisa de poppler, nem de PyMuPDF, nem de tesseract.

FORA DO MAC:
  Tenta o tesseract, se estiver instalado (brew install tesseract ou
  apt install tesseract-ocr). Se não houver, diz que não há motor — nunca
  finge que leu.
"""

import os
import shutil
import subprocess
import sys
import tempfile

PASTA = os.path.expanduser("~/.maestral")
FONTE_SWIFT = os.path.join(PASTA, "ocr-vision.swift")
EXE_SWIFT = os.path.join(PASTA, "ocr-vision")

# O diagnostico do Swift fica aqui, para a tela e o CLI mostrarem o motivo
# real. Antes eu engolia o stderr e o usuario so via "0 caracteres".
_ULTIMO_ERRO = {"texto": ""}

MAX_PAGINAS = 60          # OCR é lento; acima disso a indexação trava
DPI = 200                 # abaixo de 150 o Vision erra muito


# ---------------------------------------------------------------------------
# o programa Swift: PDF -> imagem -> texto, tudo num binário
# ---------------------------------------------------------------------------

PROGRAMA_SWIFT = r'''
import Foundation
import Vision
import AppKit
import PDFKit
import CoreGraphics

// Um binario, duas funcoes, para o Mac nao precisar de nada instalado:
//   PDF -> imagem por pagina (PDFKit)
//   imagem -> texto (Vision)
//
// Saida (stdout): texto da pagina, depois uma linha "---".
// Ao terminar cada arquivo, uma linha "=====".
// Diagnostico vai para stderr, para o Python poder mostrar o erro real em
// vez de so dizer "0 caracteres".

func falar(_ m: String) {
    FileHandle.standardError.write((m + "\n").data(using: .utf8)!)
}

func ocr(_ img: CGImage, _ pagina: Int) -> String {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true

    // Portugues pode nao estar disponivel nesta versao do macOS. Se o
    // perform falhar por causa do idioma, tenta de novo sem escolher.
    var idiomas: [[String]] = [["pt-BR", "en-US"], []]

    for (i, lista) in idiomas.enumerated() {
        if !lista.isEmpty { req.recognitionLanguages = lista }
        let handler = VNImageRequestHandler(cgImage: img, options: [:])
        do {
            try handler.perform([req])
            var linhas: [String] = []
            if let obs = req.results {
                for o in obs {
                    if let top = o.topCandidates(1).first { linhas.append(top.string) }
                }
            }
            falar("pagina \(pagina): \(linhas.count) linha(s), idiomas=\(lista.isEmpty ? "auto" : lista.joined(separator: ","))")
            return linhas.joined(separator: "\n")
        } catch {
            falar("pagina \(pagina): ERRO no perform (tentativa \(i + 1)): \(error.localizedDescription)")
        }
    }
    return ""
}

func paginasDoPDF(_ caminho: String, _ maxPaginas: Int) -> [CGImage] {
    guard let doc = PDFDocument(url: URL(fileURLWithPath: caminho)) else {
        falar("PDFDocument NAO abriu: \(caminho)")
        return []
    }
    falar("PDF aberto: \(doc.pageCount) pagina(s), bloqueado=\(doc.isLocked)")

    var saida: [CGImage] = []
    let total = min(doc.pageCount, maxPaginas)
    let escala: CGFloat = 200.0 / 72.0

    for i in 0..<total {
        guard let page = doc.page(at: i) else {
            falar("pagina \(i): PDFDocument nao devolveu a pagina")
            continue
        }
        let b = page.bounds(for: .mediaBox)
        let w = Int(b.width * escala)
        let h = Int(b.height * escala)
        if w <= 0 || h <= 0 {
            falar("pagina \(i): tamanho invalido \(w)x\(h)")
            continue
        }
        guard let ctx = CGContext(
            data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        ) else {
            falar("pagina \(i): nao criei o contexto de desenho")
            continue
        }
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.scaleBy(x: escala, y: escala)
        page.draw(with: .mediaBox, to: ctx)
        if let img = ctx.makeImage() {
            falar("pagina \(i): imagem \(w)x\(h) gerada")
            saida.append(img)
        } else {
            // Plano B: o proprio PDFKit desenha a miniatura da pagina.
            // Antes eu so desistia, e a pagina ficava de fora sem explicacao.
            falar("pagina \(i): makeImage devolveu nil, tentando thumbnail")
            let thumb = page.thumbnail(of: NSSize(width: w, height: h), for: .mediaBox)
            if let cg2 = thumb.cgImage(forProposedRect: nil, context: nil, hints: nil) {
                falar("pagina \(i): thumbnail ok")
                saida.append(cg2)
            } else {
                falar("pagina \(i): thumbnail tambem falhou")
            }
        }
    }
    return saida
}

let maxPaginas = 60

for caminho in CommandLine.arguments.dropFirst() {
    falar("=== arquivo: \(caminho)")
    let ext = (caminho as NSString).pathExtension.lowercased()
    if ext == "pdf" {
        let paginas = paginasDoPDF(caminho, maxPaginas)
        if paginas.isEmpty {
            falar("nenhuma pagina virou imagem")
            print("---")
        } else {
            for (i, img) in paginas.enumerated() {
                print(ocr(img, i))
                print("---")
            }
        }
    } else if let img = NSImage(contentsOfFile: caminho),
              let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) {
        print(ocr(cg, 0))
        print("---")
    } else {
        falar("nao abri a imagem: \(caminho)")
        print("---")
    }
    print("=====")
}
'''


def _compilar_mac() -> str:
    """
    Compila o binário do OCR uma vez e reaproveita.

    Compilar custa ~3 s. Se eu compilasse por página, um manual de 60
    páginas levaria 3 minutos só de compilação.
    """
    if not shutil.which("swiftc"):
        return ""

    try:
        os.makedirs(PASTA, exist_ok=True)

        # Recompila quando o CONTEUDO muda, nao quando a data muda.
        #
        # Comparar data era um erro grave: eu edito o PROGRAMA_SWIFT aqui no
        # .py, mas a fonte em disco (~/.maestral/ocr-vision.swift) continua a
        # antiga, e o binario tambem. Resultado: a correcao nunca chegava na
        # maquina, e o OCR continuava com o bug. Comparar o texto resolve.
        precisa = True
        if os.path.exists(EXE_SWIFT) and os.path.exists(FONTE_SWIFT):
            try:
                with open(FONTE_SWIFT, encoding="utf-8") as f:
                    fonte_atual = f.read()
                precisa = fonte_atual.strip() != PROGRAMA_SWIFT.strip()
            except Exception:
                precisa = True

        if precisa:
            with open(FONTE_SWIFT, "w", encoding="utf-8") as f:
                f.write(PROGRAMA_SWIFT)
            r = subprocess.run(
                ["swiftc", "-O", "-o", EXE_SWIFT, FONTE_SWIFT],
                capture_output=True,
                text=True,
                timeout=300,
            )
            if r.returncode != 0 or not os.path.exists(EXE_SWIFT):
                return ""
            os.chmod(EXE_SWIFT, 0o755)

        return EXE_SWIFT
    except Exception:
        return ""


def _ocr_mac(caminhos: list[str]) -> list[str]:
    """Roda o binário do Vision. Devolve um texto por arquivo."""
    exe = _compilar_mac()
    if not exe or not caminhos:
        return []

    try:
        r = subprocess.run(
            [exe] + list(caminhos),
            capture_output=True,
            text=True,
            timeout=900,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return []

    if r.returncode != 0:
        # nao esconder: o erro do swiftc/swift e o que explica "0 caracteres"
        _ULTIMO_ERRO["texto"] = (r.stderr or "").strip()[-1200:]
        return []

    _ULTIMO_ERRO["texto"] = (r.stderr or "").strip()[-1200:]

    saida = r.stdout or ""
    por_arquivo = saida.split("=====")

    resultado = []
    for bloco in por_arquivo:
        paginas = [p.strip() for p in bloco.split("---")]
        paginas = [p for p in paginas if p]
        resultado.append("\n".join(paginas))

    # tira o vazio do fim e alinha com a quantidade pedida
    while len(resultado) > len(caminhos) and not resultado[-1]:
        resultado.pop()
    while len(resultado) < len(caminhos):
        resultado.append("")

    return resultado[: len(caminhos)]


# ---------------------------------------------------------------------------
# plano B: tesseract
# ---------------------------------------------------------------------------

def _tem_tesseract() -> bool:
    try:
        import pytesseract

        pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


def _ocr_tesseract(caminhos: list[str]) -> list[str]:
    try:
        import pytesseract
        from PIL import Image
    except Exception:
        return []

    saidas = []
    for caminho in caminhos:
        try:
            saidas.append(
                pytesseract.image_to_string(
                    Image.open(caminho), lang="por+eng"
                ).strip()
            )
        except Exception:
            saidas.append("")
    return saidas


# ---------------------------------------------------------------------------
# PDF -> imagens, quando o motor é o tesseract (que só lê imagem)
# ---------------------------------------------------------------------------

def _pdf_para_imagens(caminho: str, pasta: str, max_paginas: int) -> list[str]:
    """Transforma páginas em PNG. Tenta três caminhos, do melhor ao que sempre existe."""
    # 1. pdftoppm (poppler)
    if shutil.which("pdftoppm"):
        base = os.path.join(pasta, "pag")
        try:
            r = subprocess.run(
                ["pdftoppm", "-png", "-r", str(DPI), "-f", "1",
                 "-l", str(max_paginas), caminho, base],
                capture_output=True, text=True, timeout=300,
            )
            if r.returncode == 0:
                imgs = sorted(
                    os.path.join(pasta, n)
                    for n in os.listdir(pasta)
                    if n.lower().endswith(".png")
                )
                if imgs:
                    return imgs
        except Exception:
            pass

    # 2. PyMuPDF (wheel do Python, sem brew)
    try:
        import fitz

        doc = fitz.open(caminho)
        imgs = []
        for i, pag in enumerate(doc):
            if i >= max_paginas:
                break
            pix = pag.get_pixmap(dpi=DPI)
            destino = os.path.join(pasta, f"pag-{i + 1:03d}.png")
            pix.save(destino)
            imgs.append(destino)
        doc.close()
        if imgs:
            return imgs
    except Exception:
        pass

    # 3. sips (macOS, sem instalar nada): só a primeira página
    if shutil.which("sips"):
        destino = os.path.join(pasta, "pag-001.png")
        try:
            r = subprocess.run(
                ["sips", "-s", "format", "png", caminho, "--out", destino],
                capture_output=True, text=True, timeout=180,
            )
            if r.returncode == 0 and os.path.exists(destino):
                return [destino]
        except Exception:
            pass

    return []


# ---------------------------------------------------------------------------
# porta de entrada
# ---------------------------------------------------------------------------

def motor() -> str:
    """Qual OCR existe nesta máquina. A tela mostra isto ao usuário."""
    if sys.platform == "darwin" and shutil.which("swiftc"):
        return "vision"
    if _tem_tesseract():
        return "tesseract"
    return "nenhum"


def descricao_motor() -> str:
    m = motor()
    if m == "vision":
        return "Vision do macOS (nativo, offline, sem instalar nada)"
    if m == "tesseract":
        return "tesseract"
    if sys.platform == "darwin":
        return (
            "nenhum: falta o swiftc. Rode no Terminal: "
            "xcode-select --install"
        )
    return (
        "nenhum: instale com 'brew install tesseract tesseract-lang' "
        "ou 'apt install tesseract-ocr tesseract-ocr-por'"
    )


def extrair(caminho: str, max_paginas: int = MAX_PAGINAS) -> dict:
    """
    Texto de um PDF escaneado (ou de uma imagem solta).

    Devolve {"ok": bool, "texto": str, "motor": str, "motivo": str}.
    Nunca inventa texto: se não houver motor, ok=False e diz por quê.
    """
    if not os.path.exists(caminho):
        return {"ok": False, "texto": "", "motor": motor(), "motivo": "arquivo não existe"}

    m = motor()
    if m == "nenhum":
        return {
            "ok": False,
            "texto": "",
            "motor": "nenhum",
            "motivo": descricao_motor(),
        }

    ext = os.path.splitext(caminho)[1].lower()

    if m == "vision":
        # o binário do Vision lê PDF direto, sem rasterizar no Python
        textos = _ocr_mac([caminho])
        texto = textos[0] if textos else ""
        if texto.strip():
            return {"ok": True, "texto": texto, "motor": "vision", "motivo": ""}

        # falhou: o motivo tem que ser o do Swift, nao um palpite meu
        detalhe = _ULTIMO_ERRO.get("texto") or ""
        return {
            "ok": False,
            "texto": "",
            "motor": "vision",
            "motivo": detalhe.strip()[-600:] or "o Vision não devolveu texto",
            "diagnostico": detalhe,
        }

    # tesseract: precisa de imagem
    try:
        with tempfile.TemporaryDirectory() as tmp:
            if ext == ".pdf":
                imagens = _pdf_para_imagens(caminho, tmp, max_paginas)
            else:
                imagens = [caminho]

            if not imagens:
                return {
                    "ok": False,
                    "texto": "",
                    "motor": m,
                    "motivo": "não consegui transformar o PDF em imagem",
                }

            textos = _ocr_tesseract(imagens)
            texto = "\n".join(t for t in textos if t.strip())
            return {
                "ok": bool(texto.strip()),
                "texto": texto,
                "motor": m,
                "motivo": "" if texto.strip() else "o OCR não reconheceu texto",
            }
    except Exception as e:
        return {
            "ok": False,
            "texto": "",
            "motor": m,
            "motivo": f"{type(e).__name__}: {e}",
        }


def estado() -> dict:
    """Para a tela mostrar se o OCR está disponível."""
    m = motor()
    return {
        "motor": m,
        "disponivel": m != "nenhum",
        "descricao": descricao_motor(),
        "binario": EXE_SWIFT if m == "vision" else None,
    }


if __name__ == "__main__":
    import json

    args = sys.argv[1:]

    # --recompilar: apaga o binario e a fonte para forcar a compilacao nova.
    # Existe porque eu entreguei uma versao em que o binario velho nunca era
    # trocado, e a correcao nao chegava na maquina.
    if args and args[0] == "--recompilar":
        for caminho in (EXE_SWIFT, FONTE_SWIFT):
            try:
                if os.path.exists(caminho):
                    os.remove(caminho)
                    print(f"apagado: {caminho}")
            except Exception as e:
                print(f"nao apaguei {caminho}: {e}")
        exe = _compilar_mac()
        if exe:
            print(f"compilado: {exe}")
        else:
            print("NAO consegui compilar — rode com o erro na tela para eu ver")
        print()
        print(json.dumps(estado(), ensure_ascii=False, indent=2))
        sys.exit(0)

    if not args:
        print(json.dumps(estado(), ensure_ascii=False, indent=2))
        sys.exit(0)

    r = extrair(args[0])
    print(json.dumps(estado(), ensure_ascii=False, indent=2))
    print()
    print(f"texto extraído: {len(r['texto'])} caracteres")
    if r.get("texto"):
        print(r["texto"][:1500])
    elif r.get("diagnostico"):
        print()
        print("--- diagnostico do OCR ---")
        print(r["diagnostico"])
