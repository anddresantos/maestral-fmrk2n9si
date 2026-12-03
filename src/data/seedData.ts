import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
  ChatMessage,
} from '@/types/brain'

export const INITIAL_MODULES: BrainModule[] = [
  {
    id: 'mod-percepcao',
    name: 'Radar de Captura',
    functionName: 'Entrada e Triagem de Informações',
    description:
      'Recebe notas rápidas, links, e-mails e estímulos brutos para organizar em uma fila inicial de processamento.',
    tags: ['Entrada', 'Triagem', 'Notas'],
    color: '#0284c7', // Sky
    position: { x: 80, y: 120 },
  },
  {
    id: 'mod-analise',
    name: 'Núcleo Racional',
    functionName: 'Processamento, Síntese e Decisão',
    description:
      'Analisa o conteúdo triado, extrai resumos, prioriza tópicos e calcula os próximos passos ideais.',
    tags: ['Análise', 'Síntese', 'Decisões'],
    color: '#7c3aed', // Violet
    position: { x: 380, y: 100 },
  },
  {
    id: 'mod-memoria',
    name: 'Arquivo Vivo',
    functionName: 'Memória de Longo Prazo e Referências',
    description:
      'Guarda modelos mentais, aprendizados consolidados, histórico de decisões e documentos essenciais indexados.',
    tags: ['Memória', 'Histórico', 'Base'],
    color: '#059669', // Emerald
    position: { x: 380, y: 380 },
  },
  {
    id: 'mod-execucao',
    name: 'Braço Motor',
    functionName: 'Execução e Publicação',
    description:
      'Transforma conclusões e tarefas em entregas finais, checklists de tarefas diárias e rotinas automatizadas.',
    tags: ['Ação', 'Execução', 'Tarefas'],
    color: '#ea580c', // Orange
    position: { x: 680, y: 220 },
  },
  {
    id: 'mod-criatividade',
    name: 'Incubadora Criativa',
    functionName: 'Brainstorming e Conexões Inusitadas',
    description:
      'Espaço livre para associar ideias distantes, gerar hipóteses e testar conceitos sem compromisso imediato.',
    tags: ['Criatividade', 'Inovação'],
    color: '#db2777', // Pink
    position: { x: 120, y: 400 },
  },
]

export const INITIAL_CONNECTIONS: BrainConnection[] = [
  {
    id: 'conn-1',
    fromModuleId: 'mod-percepcao',
    toModuleId: 'mod-analise',
    label: 'Envio de dados brutos',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'conn-2',
    fromModuleId: 'mod-analise',
    toModuleId: 'mod-memoria',
    label: 'Salvar aprendizados',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'conn-3',
    fromModuleId: 'mod-analise',
    toModuleId: 'mod-execucao',
    label: 'Diretrizes de ação',
    createdAt: new Date().toISOString(),
  },
]

export const INITIAL_DELEGATIONS: BrainDelegation[] = [
  {
    id: 'del-1',
    fromModuleId: 'mod-percepcao',
    toModuleId: 'mod-analise',
    taskName: 'Filtragem de ruído e categorização primária',
    description:
      'O Radar de Captura envia notas soltas para o Núcleo Racional classificar por relevância e urgência.',
    status: 'ativa',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'del-2',
    fromModuleId: 'mod-analise',
    toModuleId: 'mod-execucao',
    taskName: 'Disparo de plano de ação diário',
    description:
      'O Núcleo Racional transforma decisões tomadas em checklist formatado para o Braço Motor cumprir.',
    status: 'ativa',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'del-3',
    fromModuleId: 'mod-analise',
    toModuleId: 'mod-memoria',
    taskName: 'Arquivamento de decisões de longo prazo',
    description:
      'Decisões e resumos são registrados no Arquivo Vivo para consulta futura sem sobrecarregar a memória de trabalho.',
    status: 'ativa',
    createdAt: new Date().toISOString(),
  },
]

export const INITIAL_SUGGESTIONS: AgentSuggestion[] = [
  {
    id: 'sug-seed-1',
    type: 'connection',
    title: 'Integrar Incubadora Criativa ao Arquivo Vivo',
    text: 'A Incubadora Criativa está sem ligação direta com o Arquivo Vivo. Conectar ambas permitirá que novas ideias se alimentem do repertório histórico.',
    status: 'pendente',
    fromModuleId: 'mod-criatividade',
    toModuleId: 'mod-memoria',
    connectionLabel: 'Consulta de referências passadas',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'sug-seed-2',
    type: 'delegation',
    title: 'Delegar Síntese de Ideias: Incubadora para Núcleo Racional',
    text: 'Recomendo que a Incubadora Criativa delegue a validação de viabilidade técnica e lógica ao Núcleo Racional antes de criar novas tarefas.',
    status: 'pendente',
    fromModuleId: 'mod-criatividade',
    toModuleId: 'mod-analise',
    taskName: 'Validação de viabilidade e síntese lógica',
    taskDescription:
      'Repassar conceitos embrionários para avaliação de custo-benefício e priorização lógica.',
    createdAt: new Date().toISOString(),
  },
]

export const INITIAL_SETTINGS: AgentSettings = {
  style: 'detalhado',
  autoAnalyzeOnOpen: true,
  suggestionSensitivity: 'alta',
}

export const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'chat-seed-1',
    sender: 'agent',
    text: 'Olá! Sou o seu Agente de Integração Cerebral. Analisei o seu cérebro digital inicial: notei 5 módulos mapeados, 3 conexões ativas e 3 delegações de função. Reparei também que a Incubadora Criativa pode se beneficiar de mais sinergia. Como gostaria de aprimorar a integração mental hoje?',
    timestamp: new Date().toISOString(),
    suggestionIds: ['sug-seed-1', 'sug-seed-2'],
  },
]
