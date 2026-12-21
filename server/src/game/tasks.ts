export type TaskDefinition = {
  type: string;
  title: string;
  description: string;
};

export type PlayerTask = TaskDefinition & {
  id: string;
  completed: boolean;
};

export const TASK_CATALOG: TaskDefinition[] = [
  {
    type: 'connect-wires',
    title: 'Conectar cables',
    description: 'Relaciona los cables con sus colores correspondientes.',
  },
  {
    type: 'calibrate',
    title: 'Calibrar sistema',
    description: 'Detén el indicador en el momento correcto.',
  },
  {
    type: 'sort-cargo',
    title: 'Clasificar suministros',
    description: 'Ordena los suministros en sus compartimentos.',
  },
  {
    type: 'memory-sequence',
    title: 'Secuencia de memoria',
    description: 'Repite correctamente la secuencia mostrada.',
  },
  {
    type: 'scan',
    title: 'Escaneo médico',
    description: 'Completa el procedimiento de escaneo.',
  },
  {
    type: 'refuel',
    title: 'Repostar',
    description: 'Transfiere el combustible hasta alcanzar el objetivo.',
  },
  {
    type: 'align-antenna',
    title: 'Alinear antena',
    description: 'Ajusta la señal hasta encontrar la frecuencia correcta.',
  },
  {
    type: 'upload-data',
    title: 'Transferir datos',
    description: 'Mantén la transferencia hasta que termine.',
  },
  {
    type: 'stabilize-reactor',
    title: 'Estabilizar reactor',
    description: 'Introduce los valores de estabilización correctos.',
  },
  {
    type: 'clean-filter',
    title: 'Limpiar filtro',
    description: 'Retira los elementos que obstruyen el filtro.',
  },
  {
    type: 'power-routing',
    title: 'Distribuir energía',
    description: 'Dirige la energía a los sistemas indicados.',
  },
  {
    type: 'restore-navigation',
    title: 'Restaurar navegación',
    description: 'Ordena los puntos para restablecer la ruta.',
  },
];

// Tipos de tarea que ya tienen minijuego jugable. El servidor solo acepta estos.
export const PLAYABLE_TASK_TYPES = new Set<string>([
  'connect-wires',
  'calibrate',
  'memory-sequence',
  'upload-data',
  'refuel',
]);

export function assignRandomTasks(count = 8): PlayerTask[] {
  const shuffled = [...TASK_CATALOG];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, count).map((task, index) => ({
    ...task,
    id: `${task.type}-${index + 1}`,
    completed: false,
  }));
}
