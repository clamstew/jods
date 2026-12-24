export const reactCodeSample = (
  counterReact: string,
  countProperty: string,
  countReact: string
) => `import { store } from 'jods';
import { useJods } from 'jods/react';

const ${counterReact} = store({ ${countProperty}: 0 });

function Counter() {
  const state = useJods(${counterReact});
  
  return (
    <button onClick={() => ${counterReact}.${countProperty}++}>
      ${countReact}: {state.${countProperty}}
    </button>
  );
}`;

export const preactCodeSample = (
  counterPreact: string,
  countProperty: string,
  countPreact: string
) => `import { store } from 'jods';
import { useJods } from 'jods/preact';

const ${counterPreact} = store({ ${countProperty}: 0 });

function Counter() {
  const state = useJods(${counterPreact});
  
  return (
    <button onClick={() => ${counterPreact}.${countProperty}++}>
      ${countPreact}: {state.${countProperty}}
    </button>
  );
}`;

export const remixCodeSample = (
  counter: string,
  countProperty: string
) => `import { defineStore, useJods } from 'jods/remix';
import { j } from 'jods/zod';

export const ${counter} = defineStore({
  name: 'counter',
  schema: j.object({
    ${countProperty}: j.number(),
    lastUpdated: j.string().optional(),
  }),
  defaults: { 
    ${countProperty}: 0,
    lastUpdated: null,
  },
  // The server keeps nothing in memory: read each user's counter...
  loader: ({ request }) => getCounter(request),
  handlers: {
    async increment({ current, request }) {
      const next = {
        ...current,
        ${countProperty}: current.${countProperty} + 1,
        lastUpdated: new Date().toISOString(),
      };
      await saveCounter(request, next); // ...and save it
      return next;
    }
  }
});

// In your component
function Counter() {
  const { stores, actions } = useJods(${counter}, 'increment');
  
  return (
    <div>
      <h1>Count: {stores.${countProperty}}</h1>
      
      {stores.lastUpdated && (
        <p className="update-time">
          Last updated: {stores.lastUpdated}
        </p>
      )}
      
      <actions.increment.Form>
        <button type="submit">Increment</button>
      </actions.increment.Form>
    </div>
  );
}`;
