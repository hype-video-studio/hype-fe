import { expect, it } from 'vitest';
import { readPlanningStream } from '~/utils/flow/planningStream';

function stream(text: string) {
  const data = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of data) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      }
    }),
    { headers: { 'content-type': 'text/event-stream;charset=UTF-8' } }
  );
}

it('reads split UTF-8, CRLF and multiple planning events', async () => {
  const steps: unknown[] = [];
  const response = stream(
    ':ping\r\n\r\nevent:step\r\ndata:{"label":"월정교"}\r\n\r\nevent:result\ndata:{"turns":[{"message":"경주"}]}\n\n'
  );
  expect(
    await readPlanningStream(response, (step) => steps.push(step))
  ).toEqual({ turns: [{ message: '경주' }] });
  expect(steps).toEqual([{ label: '월정교' }]);
});

it('does not accept partial or failed results as saved turns', async () => {
  await expect(
    readPlanningStream(stream('event:result\ndata:{"turns":['), () => {})
  ).rejects.toMatchObject({ status: 502 });
  await expect(
    readPlanningStream(stream('event:failure\ndata:429\n\n'), () => {})
  ).rejects.toMatchObject({ status: 429 });
});
