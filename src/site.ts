export const SITE = {
  name: 'Swayam',
  description: 'Articles and tools about how computers work, at every depth.',
};

/** The seven layers, surface first. Every piece on the site belongs to one, and its cover pattern comes from it. */
export const LAYERS = [
  { id: 'interfaces', name: 'Interfaces', about: 'What people see and touch: pictures, input, delay.' },
  { id: 'networks', name: 'Networks', about: 'How machines reach each other, and what goes wrong on the way.' },
  { id: 'security', name: 'Security', about: 'How systems get broken into, and how to keep people out.' },
  { id: 'languages', name: 'Languages', about: 'Turning text into something a machine can run.' },
  { id: 'operating-systems', name: 'Operating systems', about: 'Sharing one machine between many programs.' },
  { id: 'machines', name: 'Machines', about: 'Processors, memory and the cost of moving things between them.' },
  { id: 'mathematics', name: 'Mathematics', about: 'The ideas everything above rests on.' },
] as const;

export type LayerId = (typeof LAYERS)[number]['id'];
export const LAYER_IDS = LAYERS.map((l) => l.id) as [LayerId, ...LayerId[]];
export const layerIndex = (id: LayerId) => LAYERS.findIndex((l) => l.id === id);
export const layerName = (id: LayerId) => LAYERS[layerIndex(id)].name;

export const showDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
