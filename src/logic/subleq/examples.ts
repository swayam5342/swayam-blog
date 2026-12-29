import hello from './examples/hello.sqa?raw';
import countdown from './examples/countdown.sqa?raw';
import echo from './examples/echo.sqa?raw';
import paddle from './examples/paddle.sqa?raw';
import dodge from './examples/dodge.sqa?raw';
import paint from './examples/paint.sqa?raw';
import rainbow from './examples/rainbow.sqa?raw';

export const EXAMPLES: { id: string; name: string; source: string; input?: string }[] = [
  { id: 'hello', name: 'Hello, world', source: hello },
  { id: 'countdown', name: 'Countdown', source: countdown },
  { id: 'echo', name: 'Echo the input', source: echo, input: 'one instruction' },
  { id: 'paddle', name: 'Game: paddle', source: paddle },
  { id: 'dodge', name: 'Game: dodge', source: dodge },
  { id: 'paint', name: 'Screen: paint', source: paint },
  { id: 'rainbow', name: 'Screen: rainbow', source: rainbow },
];
