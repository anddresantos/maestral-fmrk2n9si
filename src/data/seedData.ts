import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
  ChatMessage,
  LearningTopic,
  BrainSnapshot,
  LinkedBrain,
} from '@/types/brain'

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString()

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

export const INITIAL_LEARNING_TOPICS: LearningTopic[] = [
  {
    id: 'top-1',
    moduleId: 'mod-analise',
    title: 'Leitura ativa e método Cornell de anotações',
    level: 'intermediario',
    progress: 55,
    sessions: 8,
    lastStudiedAt: daysAgo(2),
    status: 'em-andamento',
    notes: 'Praticar o resumo por tópicos após cada leitura longa.',
    createdAt: daysAgo(30),
  },
  {
    id: 'top-2',
    moduleId: 'mod-memoria',
    title: 'Repetição espaçada e cartões de memorização',
    level: 'basico',
    progress: 25,
    sessions: 3,
    lastStudiedAt: daysAgo(1),
    status: 'em-andamento',
    notes: 'Revisar o baralho de cartões três vezes por semana.',
    createdAt: daysAgo(20),
  },
  {
    id: 'top-3',
    moduleId: 'mod-execucao',
    title: 'Rotinas de execução e construção de hábitos',
    level: 'iniciante',
    progress: 10,
    sessions: 1,
    lastStudiedAt: daysAgo(15),
    status: 'pausado',
    notes: 'Tema pausado para retomar depois do projeto atual.',
    createdAt: daysAgo(25),
  },
  {
    id: 'top-4',
    moduleId: 'mod-criatividade',
    title: 'Brainstorming lateral e associações distantes',
    level: 'iniciante',
    progress: 5,
    sessions: 0,
    lastStudiedAt: null,
    status: 'em-andamento',
    notes: 'Nenhuma sessão registrada ainda: tema recém-criado.',
    createdAt: daysAgo(5),
  },
  {
    id: 'top-5',
    moduleId: 'mod-percepcao',
    title: 'Curadoria de fontes e leitura rápida',
    level: 'avancado',
    progress: 80,
    sessions: 14,
    lastStudiedAt: daysAgo(21),
    status: 'em-andamento',
    notes: 'Tema avançado que esfriou: falta retomar a prática semanal.',
    createdAt: daysAgo(60),
  },
]

// Cérebro companheiro de exemplo, criado localmente ao parear (sem rede externa).
export type CompanionBrainTemplate = Omit<LinkedBrain, 'pairedAt' | 'lastActiveAt'>

const COMPANION_STATE: BrainSnapshot = {
  modules: [
    {
      id: 'cmp-ensaio',
      name: 'Sala de Ensaio',
      functionName: 'Revisão e Simulação de Conhecimentos',
      description:
        'Espaço onde os conceitos do cérebro principal são testados em perguntas, simulados e desafios antes de virarem aprendizado consolidado.',
      tags: ['Ensaio', 'Revisão', 'Simulação'],
      color: '#0d9488',
      position: { x: 120, y: 120 },
    },
    {
      id: 'cmp-tutor',
      name: 'Tutor de Repetição',
      functionName: 'Agendamento de Revisões Espaçadas',
      description:
        'Calcula quando cada tema de aprendizado deve ser revisitado e dispara sessões curtas de reforço para o conhecimento não esfriar.',
      tags: ['Rotina', 'Memória'],
      color: '#2563eb',
      position: { x: 420, y: 100 },
    },
    {
      id: 'cmp-observador',
      name: 'Observador Externo',
      functionName: 'Diagnóstico e Feedback de Estudo',
      description:
        'Avalia o desempenho do cérebro principal, aponta pontos cegos e indica onde treinar mais para expandir o mapa.',
      tags: ['Feedback', 'Diagnóstico'],
      color: '#d97706',
      position: { x: 140, y: 380 },
    },
    {
      id: 'cmp-diario',
      name: 'Diário de Treino',
      functionName: 'Registro de Sessões e Progresso',
      description:
        'Guarda o histórico de sessões de estudo, acertos e erros para acompanhar a evolução do treinamento ao longo do tempo.',
      tags: ['Histórico', 'Progresso'],
      color: '#7c3aed',
      position: { x: 460, y: 360 },
    },
  ],
  connections: [
    {
      id: 'cmp-conn-1',
      fromModuleId: 'cmp-ensaio',
      toModuleId: 'cmp-tutor',
      label: 'Temas prontos para revisar',
      createdAt: daysAgo(1),
    },
    {
      id: 'cmp-conn-2',
      fromModuleId: 'cmp-observador',
      toModuleId: 'cmp-ensaio',
      label: 'Pontos cegos a treinar',
      createdAt: daysAgo(1),
    },
    {
      id: 'cmp-conn-3',
      fromModuleId: 'cmp-tutor',
      toModuleId: 'cmp-diario',
      label: 'Sessões concluídas',
      createdAt: daysAgo(1),
    },
  ],
  delegations: [],
  learningTopics: [
    {
      id: 'cmp-top-1',
      moduleId: 'cmp-ensaio',
      title: 'Técnicas de simulação e perguntas ativas',
      level: 'intermediario',
      progress: 40,
      sessions: 4,
      lastStudiedAt: daysAgo(1),
      status: 'em-andamento',
      notes: 'Companheiro treina o cérebro principal por meio de ensaios.',
      createdAt: daysAgo(15),
    },
  ],
}

export const COMPANION_BRAIN_TEMPLATE: CompanionBrainTemplate = {
  id: 'brain-companheiro',
  name: 'Cérebro Companheiro',
  description:
    'Cérebro de exemplo pareado localmente: auxilia no gerenciamento do aprendizado, na revisão e no treinamento do cérebro principal.',
  kind: 'companheiro',
  origin: 'companheiro',
  state: COMPANION_STATE,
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
