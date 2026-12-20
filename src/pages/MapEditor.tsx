import React, { useState, useRef, useEffect, useId } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Link as LinkIcon,
  Sparkles,
  Info,
  Maximize2,
  Trash2,
  HelpCircle,
  X,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Locate,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// Lona lógica do mapa. Maior que a tela de propósito: com zoom e pan o mapa
// pode ser maior que a janela sem prejuízo. Antes, sem zoom nem pan, nó fora
// da área visível ficava inalcançável.
const LONA_LARGURA = 6000
const LONA_ALTURA = 4000
const ZOOM_MIN = 0.25
const ZOOM_MAX = 2
const LARGURA_NO = 220
const ALTURA_NO = 150

export default function MapEditor() {
  const {
    modules,
    connections,
    delegations,
    updateModulePosition,
    addConnection,
    deleteConnection,
    requestAgentSuggestions,
  } = useBrain()

  const [connectingFromId, setConnectingFromId] = useState<string | null>(null)
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null)
  const [draggingModuleId, setDraggingModuleId] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isNewConnectionModalOpen, setIsNewConnectionModalOpen] = useState(false)
  const [modalFromId, setModalFromId] = useState<string>('')
  const [modalToId, setModalToId] = useState<string>('')
  const [modalLabel, setModalLabel] = useState<string>('')

  const labelInputId = useId()
  const mapCanvasRef = useRef<HTMLDivElement>(null)

  // Zoom e deslocamento da lona
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [arrastandoFundo, setArrastandoFundo] = useState(false)
  const inicioPan = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const jaAjustouNaAbertura = useRef(false)

  useEffect(() => {
    document.title = 'Editor de Mapa | Agente de Integração Cerebral'
  }, [])

  // Iniciar arraste do módulo
  const handlePointerDownModule = (
    e: React.PointerEvent<HTMLDivElement>,
    modId: string,
    currentPos: { x: number; y: number },
  ) => {
    // Apenas clique primário
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('button') || target.closest('a')) {
      return
    }

    const rect = mapCanvasRef.current?.getBoundingClientRect()
    if (!rect) return

    // Converte a posição do cursor para coordenadas da lona (desfaz zoom e pan)
    const clickX = (e.clientX - rect.left - pan.x) / zoom
    const clickY = (e.clientY - rect.top - pan.y) / zoom

    setDraggingModuleId(modId)
    setDragOffset({
      x: clickX - currentPos.x,
      y: clickY - currentPos.y,
    })
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!mapCanvasRef.current) return

    // Pan: arrastando o fundo do mapa
    if (arrastandoFundo) {
      setPan({
        x: inicioPan.current.panX + (e.clientX - inicioPan.current.x),
        y: inicioPan.current.panY + (e.clientY - inicioPan.current.y),
      })
      return
    }

    if (!draggingModuleId) return

    const rect = mapCanvasRef.current.getBoundingClientRect()
    // Desfaz zoom e pan para mover o nó na coordenada certa da lona
    const newX = Math.max(
      0,
      Math.min(
        LONA_LARGURA - LARGURA_NO,
        (e.clientX - rect.left - pan.x) / zoom - dragOffset.x,
      ),
    )
    const newY = Math.max(
      0,
      Math.min(
        LONA_ALTURA - ALTURA_NO,
        (e.clientY - rect.top - pan.y) / zoom - dragOffset.y,
      ),
    )

    updateModulePosition(draggingModuleId, {
      x: Math.round(newX),
      y: Math.round(newY),
    })
  }

  // Começa o pan ao pressionar o fundo (não o cartão, nem botão/link)
  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const alvo = e.target as HTMLElement
    if (alvo.closest('button') || alvo.closest('a') || alvo.closest('[data-mapa-no]')) return
    setArrastandoFundo(true)
    inicioPan.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
  }

  // Zoom com a roda do mouse / trackpad, ancorado no cursor
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!mapCanvasRef.current) return
    // ctrlKey = pinch do trackpad no Chrome/Safari
    const fator = e.deltaY > 0 ? 0.9 : 1.1
    aplicarZoom(zoom * fator, e.clientX, e.clientY)
  }

  /** Aplica um zoom, mantendo o ponto sob o cursor no mesmo lugar. */
  const aplicarZoom = (novoZoom: number, cursorX?: number, cursorY?: number) => {
    const alvo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novoZoom))
    if (alvo === zoom) return

    const rect = mapCanvasRef.current?.getBoundingClientRect()
    if (!rect || cursorX === undefined || cursorY === undefined) {
      setZoom(alvo)
      return
    }

    const cx = cursorX - rect.left
    const cy = cursorY - rect.top
    // o ponto da lona sob o cursor precisa continuar sob o cursor
    setPan({
      x: cx - ((cx - pan.x) / zoom) * alvo,
      y: cy - ((cy - pan.y) / zoom) * alvo,
    })
    setZoom(alvo)
  }

  /** Enquadra todos os módulos na área visível. */
  const ajustarAVista = () => {
    const el = mapCanvasRef.current
    if (!el || modules.length === 0) {
      setZoom(1)
      setPan({ x: 0, y: 0 })
      return
    }

    const larg = el.clientWidth
    const alt = el.clientHeight
    const pad = 40

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const m of modules) {
      minX = Math.min(minX, m.position.x)
      minY = Math.min(minY, m.position.y)
      maxX = Math.max(maxX, m.position.x + LARGURA_NO)
      maxY = Math.max(maxY, m.position.y + ALTURA_NO)
    }

    const largConteudo = Math.max(1, maxX - minX)
    const altConteudo = Math.max(1, maxY - minY)

    const escala = Math.min(
      ZOOM_MAX,
      Math.max(
        ZOOM_MIN,
        Math.min((larg - pad * 2) / largConteudo, (alt - pad * 2) / altConteudo),
      ),
    )

    setZoom(escala)
    setPan({
      x: -minX * escala + (larg - largConteudo * escala) / 2,
      y: -minY * escala + (alt - altConteudo * escala) / 2,
    })
  }

  // Enquadra na abertura, uma vez só (senão brigaria com o zoom do usuário)
  useEffect(() => {
    if (jaAjustouNaAbertura.current) return
    if (modules.length === 0) return
    jaAjustouNaAbertura.current = true
    const t = setTimeout(ajustarAVista, 60)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules.length])

  const handlePointerUpCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (arrastandoFundo) setArrastandoFundo(false)

    if (draggingModuleId) {
      setDraggingModuleId(null)
      try {
        ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
      } catch {
        // Safe ignore
      }
    }
  }

  // Interação de conexão
  const handleNodeConnectClick = (modId: string) => {
    if (!connectingFromId) {
      setConnectingFromId(modId)
    } else if (connectingFromId === modId) {
      setConnectingFromId(null)
    } else {
      // Conectar connectingFromId -> modId
      addConnection(connectingFromId, modId)
      setConnectingFromId(null)
    }
  }

  const handleOpenManualConnectionModal = (presetFromId?: string) => {
    if (presetFromId) {
      setModalFromId(presetFromId)
      const other = modules.find((m) => m.id !== presetFromId)
      setModalToId(other ? other.id : '')
    } else if (modules.length >= 2) {
      setModalFromId(modules[0].id)
      setModalToId(modules[1].id)
    }
    setModalLabel('')
    setIsNewConnectionModalOpen(true)
  }

  const handleCreateConnectionFromModal = () => {
    if (!modalFromId || !modalToId) return
    addConnection(modalFromId, modalToId, modalLabel)
    setIsNewConnectionModalOpen(false)
  }

  // Obter centro de cada nó (card tem largura 220px, altura média 120px)
  const getNodeCenter = (modId: string) => {
    const mod = modules.find((m) => m.id === modId)
    if (!mod) return { x: 0, y: 0 }
    return {
      x: mod.position.x + 110,
      y: mod.position.y + 60,
    }
  }

  return (
    <div className="flex-1 flex flex-col h-[calc(100dvh-4rem)] bg-slate-100 overflow-hidden">
      {/* Top action toolbar */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-bold text-slate-900">Editor de Mapa Mental</h1>
          <span className="text-xs text-slate-500 hidden sm:inline">
            • Arraste os cartões e ligue com linhas
          </span>
          {connectingFromId && (
            <Badge variant="default" className="bg-amber-600 text-white animate-pulse text-xs">
              Selecione o segundo módulo para conectar
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          {connectingFromId ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConnectingFromId(null)}
              className="text-xs border-amber-300 text-amber-800 bg-amber-50"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Cancelar Ligação
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenManualConnectionModal()}
              disabled={modules.length < 2}
              className="text-xs"
            >
              <LinkIcon className="h-3.5 w-3.5 mr-1 text-indigo-600" />
              Conectar Módulos
            </Button>
          )}

          <Button asChild size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-xs">
            <Link to="/criar-modulo">
              <Plus className="h-3.5 w-3.5 mr-1" />
              Nova Parte
            </Link>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => requestAgentSuggestions()}
            className="text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1 text-indigo-600" />
            <span className="hidden md:inline">Pedir Sugestões ao Agente</span>
            <span className="md:hidden">IA Sugerir</span>
          </Button>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div
        ref={mapCanvasRef}
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMoveCanvas}
        onPointerUp={handlePointerUpCanvas}
        onWheel={handleWheel}
        className={`relative flex-1 w-full h-full overflow-hidden select-none bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] touch-none ${
          arrastandoFundo ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Camada da lona: tudo aqui dentro é afetado por zoom e pan */}
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            width: LONA_LARGURA,
            height: LONA_ALTURA,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: arrastandoFundo ? 'none' : 'transform 80ms ease-out',
          }}
        >
        {/* SVG layer for connection lines */}
        <svg
          width={LONA_LARGURA}
          height={LONA_ALTURA}
          className="absolute top-0 left-0 pointer-events-none z-0"
        >
          <defs>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="16"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#6366f1" />
            </marker>
            <marker
              id="arrow-selected"
              viewBox="0 0 10 10"
              refX="16"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626" />
            </marker>
          </defs>

          {connections.map((conn) => {
            const p1 = getNodeCenter(conn.fromModuleId)
            const p2 = getNodeCenter(conn.toModuleId)
            if (!p1.x && !p2.x) return null

            const isSelected = selectedConnectionId === conn.id
            const midX = (p1.x + p2.x) / 2
            const midY = (p1.y + p2.y) / 2

            // Curva suave bezier
            const dx = p2.x - p1.x
            const dy = p2.y - p1.y
            const cx1 = p1.x + dx * 0.3
            const cy1 = p1.y + dy * 0.1
            const cx2 = p1.x + dx * 0.7
            const cy2 = p2.y - dy * 0.1

            const pathD = `M ${p1.x} ${p1.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p2.x} ${p2.y}`

            return (
              <g key={conn.id} className="pointer-events-auto cursor-pointer group">
                {/* Linha invisível mais larga para clique fácil */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="20"
                  onClick={() => setSelectedConnectionId(isSelected ? null : conn.id)}
                />

                {/* Linha visível */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={isSelected ? '#dc2626' : '#6366f1'}
                  strokeWidth={isSelected ? '3.5' : '2.5'}
                  strokeDasharray={isSelected ? '6,4' : 'none'}
                  markerEnd={isSelected ? 'url(#arrow-selected)' : 'url(#arrow-default)'}
                  className="transition-colors group-hover:stroke-indigo-400"
                />

                {/* Rótulo da conexão no ponto médio se houver */}
                {conn.label && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x="-60"
                      y="-12"
                      width="120"
                      height="24"
                      rx="12"
                      fill="#ffffff"
                      stroke="#e2e8f0"
                      strokeWidth="1"
                      className="shadow-2xs"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#475569"
                      fontWeight="600"
                      className="pointer-events-none select-none"
                    >
                      {conn.label.length > 18 ? `${conn.label.slice(0, 16)}...` : conn.label}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
        </svg>

        {/* Selected connection float card */}
        {selectedConnectionId && (
          <div className="absolute top-4 left-4 z-30 bg-white/95 backdrop-blur rounded-xl p-3 shadow-lg border border-slate-200 text-xs flex items-center gap-3">
            <div>
              <p className="font-semibold text-slate-800">Linha de conexão selecionada</p>
              <p className="text-slate-500 text-[11px]">Deseja desconectar este canal?</p>
            </div>
            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs px-2"
              onClick={() => {
                deleteConnection(selectedConnectionId)
                setSelectedConnectionId(null)
              }}
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Remover Linha
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs px-2"
              onClick={() => setSelectedConnectionId(null)}
            >
              Fechar
            </Button>
          </div>
        )}

        {/* Módulos (Nós) arrastáveis */}
        {modules.map((mod) => {
          const isConnectingSource = connectingFromId === mod.id
          const isDragging = draggingModuleId === mod.id

          const nodeDelegations = delegations.filter(
            (d) => d.fromModuleId === mod.id || d.toModuleId === mod.id,
          )

          return (
            <div
              key={mod.id}
              data-mapa-no="true"
              style={{
                transform: `translate(${mod.position.x}px, ${mod.position.y}px)`,
                width: '220px',
              }}
              onPointerDown={(e) => handlePointerDownModule(e, mod.id, mod.position)}
              className={`absolute top-0 left-0 bg-white rounded-2xl p-3.5 shadow-md border-2 transition-shadow cursor-grab active:cursor-grabbing select-none z-10 ${
                isDragging ? 'shadow-2xl ring-2 ring-indigo-400 z-30' : ''
              } ${
                isConnectingSource
                  ? 'border-amber-500 ring-4 ring-amber-300/60'
                  : 'border-slate-200 hover:border-indigo-400'
              }`}
            >
              {/* Header do nó */}
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-2 overflow-hidden">
                  <div
                    className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: mod.color || '#6366f1' }}
                    aria-hidden="true"
                  />
                  <h2 className="font-bold text-xs text-slate-900 truncate" title={mod.name}>
                    {mod.name}
                  </h2>
                </div>
                <Link
                  to={`/detalhes/${mod.id}`}
                  aria-label={`Ver detalhes de ${mod.name}`}
                  className="text-slate-400 hover:text-indigo-600 transition-colors p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Função primária */}
              <p className="text-[11px] font-semibold text-indigo-700 line-clamp-1 mb-1">
                {mod.functionName}
              </p>

              <p className="text-[10px] text-slate-500 line-clamp-2 leading-tight mb-2.5">
                {mod.description}
              </p>

              {/* Botão de conexão rápida */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={isConnectingSource ? 'default' : 'outline'}
                  onClick={() => handleNodeConnectClick(mod.id)}
                  className={`h-6 text-[10px] px-2 w-full font-medium ${
                    isConnectingSource
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'
                  }`}
                >
                  <LinkIcon className="h-2.5 w-2.5 mr-1" />
                  {isConnectingSource
                    ? 'Cancelar'
                    : connectingFromId
                      ? 'Ligar aqui'
                      : 'Ligar parte'}
                </Button>
              </div>

              {nodeDelegations.length > 0 && (
                <div className="mt-1.5 text-[9px] text-slate-400 flex items-center justify-between">
                  <span>{nodeDelegations.length} delegação(ões)</span>
                </div>
              )}
            </div>
          )
        })}
        </div>{/* fim da camada da lona */}

        {/* Controles de zoom */}
        <div className="absolute bottom-4 right-4 z-20 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-sm flex items-center gap-0.5 p-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => aplicarZoom(zoom / 1.2)}
            aria-label="Diminuir zoom"
            title="Diminuir zoom"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-[11px] text-slate-600 w-11 text-center tabular-nums select-none">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => aplicarZoom(zoom * 1.2)}
            aria-label="Aumentar zoom"
            title="Aumentar zoom"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <div className="w-px h-5 bg-slate-200 mx-0.5" />
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-[11px] gap-1"
            onClick={ajustarAVista}
            title="Enquadrar todos os módulos"
          >
            <Locate className="h-3.5 w-3.5" />
            Ajustar
          </Button>
        </div>

        {/* Dica de uso fixa no canto inferior */}
        <div className="absolute bottom-4 left-4 z-20 bg-white/90 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-2 text-[11px] text-slate-600 shadow-sm max-w-sm hidden sm:flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
          <span>
            Arraste os nós para organizar seu fluxo de raciocínio. Clique em &quot;Ligar parte&quot;
            para traçar uma nova linha entre módulos.
          </span>
        </div>
      </div>

      {/* Modal para criar conexão com rótulo */}
      <Dialog open={isNewConnectionModalOpen} onOpenChange={setIsNewConnectionModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Conectar Duas Partes do Cérebro</DialogTitle>
            <DialogDescription>
              Estabeleça uma via de transmissão de dados ou decisões entre dois módulos.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold">Módulo de Origem</Label>
              <Select value={modalFromId} onValueChange={setModalFromId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Escolha a origem" />
                </SelectTrigger>
                <SelectContent>
                  {modules.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-semibold">Módulo de Destino</Label>
              <Select value={modalToId} onValueChange={setModalToId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Escolha o destino" />
                </SelectTrigger>
                <SelectContent>
                  {modules
                    .filter((m) => m.id !== modalFromId)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor={labelInputId} className="text-xs font-semibold">
                Rótulo da Linha (opcional)
              </Label>
              <Input
                id={labelInputId}
                placeholder="Ex: Envio de relatórios, Validação lógica..."
                value={modalLabel}
                onChange={(e) => setModalLabel(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsNewConnectionModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleCreateConnectionFromModal}
              disabled={!modalFromId || !modalToId || modalFromId === modalToId}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              Criar Conexão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
