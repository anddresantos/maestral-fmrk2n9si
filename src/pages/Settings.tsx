import { useEffect, useState } from 'react'
import {
  Settings as SettingsIcon,
  Sliders,
  RotateCcw,
  Sparkles,
  Bot,
  ShieldCheck,
  Check,
  HelpCircle,
  Mail,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { AgentStyle } from '@/types/brain'
import { getAllowedSenders, parseSenderList } from '@/services/mailCarrier'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

export default function Settings() {
  const { settings, updateSettings, resetToDefault, modules, connections, delegations } = useBrain()

  const [selectedStyle, setSelectedStyle] = useState<AgentStyle>(settings.style)
  const [autoAnalyze, setAutoAnalyze] = useState(settings.autoAnalyzeOnOpen)
  const [sensitivity, setSensitivity] = useState(settings.suggestionSensitivity)
  const [senders, setSenders] = useState(() => getAllowedSenders(settings).join(', '))

  const handleSaveSenders = () => {
    const list = parseSenderList(senders)
    if (list.length === 0) {
      toast.error('Informe ao menos um remetente.')
      return
    }
    setSenders(list.join(', '))
    updateSettings({ allowedSenders: list })
  }

  useEffect(() => {
    document.title = 'Configurações | Agente de Integração Cerebral'
  }, [])

  const handleSaveStyle = (style: AgentStyle) => {
    setSelectedStyle(style)
    updateSettings({ style })
  }

  const handleToggleAutoAnalyze = (checked: boolean) => {
    setAutoAnalyze(checked)
    updateSettings({ autoAnalyzeOnOpen: checked })
  }

  const handleSetSensitivity = (val: 'alta' | 'media' | 'baixa') => {
    setSensitivity(val)
    updateSettings({ suggestionSensitivity: val })
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
            <SettingsIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Configurações do Agente</h1>
            <p className="text-xs text-slate-500">
              Personalize o comportamento do agente de IA e a gestão do seu cérebro digital.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* Comportamento do Agente (Mais detalhista vs. Mais direto) */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle className="text-base font-bold text-slate-900">
                Estilo de Resposta do Agente
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-slate-500">
              Escolha como o agente de regras formula sugestões no chat e nas justificativas.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-0 space-y-4">
            <fieldset className="space-y-3">
              <legend className="sr-only">Selecione o estilo do agente</legend>
              <RadioGroup
                value={selectedStyle}
                onValueChange={(val) => handleSaveStyle(val as AgentStyle)}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {/* Opção 1: Detalhado */}
                <label
                  htmlFor="style-detalhado"
                  className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                    selectedStyle === 'detalhado'
                      ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <RadioGroupItem value="detalhado" id="style-detalhado" className="mt-1" />
                  <div className="space-y-1">
                    <span className="font-bold text-sm text-slate-900 block">
                      Mais Detalhista & Analítico
                    </span>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Explica os impactos cognitivos, motivos lógicos de cada conexão sugerida e
                      como as funções delegadas evitam sobrecarga mental.
                    </p>
                    <div className="pt-1 text-[11px] text-indigo-700 font-medium">
                      Ideal para planejamento estratégico e reflexão profunda.
                    </div>
                  </div>
                </label>

                {/* Opção 2: Direto */}
                <label
                  htmlFor="style-direto"
                  className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                    selectedStyle === 'direto'
                      ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <RadioGroupItem value="direto" id="style-direto" className="mt-1" />
                  <div className="space-y-1">
                    <span className="font-bold text-sm text-slate-900 block">
                      Mais Direto & Prático
                    </span>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Respostas curtas, tópicos concisos e ações diretas com foco em executar
                      rapidamente as ligações e tarefas.
                    </p>
                    <div className="pt-1 text-[11px] text-indigo-700 font-medium">
                      Ideal para quem prefere rapidez e objetividade.
                    </div>
                  </div>
                </label>
              </RadioGroup>
            </fieldset>
          </CardContent>
        </Card>

        {/* Sensibilidade de Sugestões e Automações */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle className="text-base font-bold text-slate-900">
                Sensibilidade Heurística da IA
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-slate-500">
              Controle o rigor com que o motor de regras identifica oportunidades de melhoria.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-0 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-slate-800">
                  Sensibilidade de Análise de Sinergia
                </span>
                <p className="text-xs text-slate-500">
                  Define a frequência e a amplitude de sugestões automáticas propostas pelo agente.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {(['baixa', 'media', 'alta'] as const).map((level) => (
                  <Button
                    key={level}
                    type="button"
                    size="sm"
                    variant={sensitivity === level ? 'default' : 'outline'}
                    onClick={() => handleSetSensitivity(level)}
                    className={`text-xs capitalize h-8 ${
                      sensitivity === level
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {level}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-100">
              <div className="space-y-0.5">
                <span className="text-sm font-semibold text-slate-800">
                  Privacidade Total e Processamento Local
                </span>
                <p className="text-xs text-slate-500">
                  Todas as regras cognitivas rodam 100% no seu navegador. Nenhum dado ou texto é
                  transmitido para servidores externos.
                </p>
              </div>
              <ShieldCheck className="h-6 w-6 text-emerald-600 shrink-0" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>

        {/* Remetentes permitidos do Correio */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="p-6 pb-4">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle className="text-base font-bold text-slate-900">
                Remetentes do Correio
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-slate-500">
              Só são executadas as cartas cujo remetente está nesta lista. Separe os nomes por
              vírgula.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-0 space-y-3">
            <Label htmlFor="allowed-senders">Remetentes permitidos</Label>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="allowed-senders"
                value={senders}
                onChange={(e) => setSenders(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="sm:flex-1"
                aria-describedby="allowed-senders-help"
              />
              <Button
                type="button"
                onClick={handleSaveSenders}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Salvar remetentes
              </Button>
            </div>
            <p id="allowed-senders-help" className="text-xs text-slate-500">
              Padrão: ollama. Os nomes não diferenciam maiúsculas de minúsculas.
            </p>
          </CardContent>
        </Card>

        {/* Zona de Restauração / Reset de Dados */}
        <Card className="border-red-100 bg-red-50/20 shadow-xs">
          <CardHeader className="p-6 pb-3">
            <div className="flex items-center gap-2 text-red-700">
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <CardTitle className="text-base font-bold text-red-900">
                Restaurar Cérebro Digital de Exemplo
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-red-700/80">
              Restaura os 5 módulos iniciais (Radar de Captura, Núcleo Racional, Arquivo Vivo, Braço
              Motor e Incubadora Criativa) com todas as conexões e delegações originais.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              Atualmente existem <strong>{modules.length} módulos</strong>,{' '}
              <strong>{connections.length} conexões</strong> e{' '}
              <strong>{delegations.length} delegações</strong> salvos neste navegador.
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="text-xs text-red-600 hover:text-red-700 border-red-200 hover:bg-red-50"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  Restaurar Exemplo Inicial
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-white">
                <AlertDialogHeader>
                  <AlertDialogTitle>Deseja restaurar o cérebro original?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta ação substituirá os módulos e alterações feitas pelo cérebro digital de
                    exemplo inicial.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={resetToDefault}
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    Confirmar Restauração
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
