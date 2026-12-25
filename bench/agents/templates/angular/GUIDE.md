# Guide: Angular 22

A component is a class with a template in HTML. State lives in signals. When a signal changes, the templates that read it are updated.

## Start

```ts
import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-counter',
  template: `<button (click)="add()">Clicked {{ count() }} times</button>`,
})
export class Counter {
  protected readonly count = signal(0);
  protected add() {
    this.count.update((count) => count + 1);
  }
}
```

The page starts with `src/app/app.ts`, `app.html` and `app.css`. A template can be in the class, as here, or in a file of its own with `templateUrl`.

## State

Call a signal to read it, in templates too: `count()`. `set(value)` replaces the value, `update(fn)` makes a new one from the old one. The next line already sees it. Several changes in one event update the page once.

Do not change objects and arrays in a signal. Make new ones, or the page does not follow:

```ts
this.todos.update((todos) => [...todos, todo]);
this.todos.update((todos) => todos.map((t) => (t.id === id ? { ...t, done: true } : t)));
```

State that several components share goes into a service. There is one of it for the whole app:

```ts
@Service()
export class Todos {
  readonly items = signal<Todo[]>([]);
  readonly open = computed(() => this.items().filter((todo) => !todo.done).length);
}

// in a component
protected readonly todos = inject(Todos);
```

`computed()` makes a value that follows from others.

## Templates

| You write | It does |
| --- | --- |
| `{{ value }}` | Shows text. `null` and `undefined` show nothing |
| `(click)="fn()"` | Listens for an event. `$event` is the event |
| `[value]="text()"` | Sets a property |
| `[class.done]="todo.done"` | Adds or removes a class |
| `[disabled]="busy()"` | Adds or removes an attribute |

Text is always shown as text, never as HTML. For conditions there are blocks:

```html
@if (user(); as user) {
  <b>{{ user.name }}</b>
} @else {
  <p>Nobody</p>
}
```

## Components and props

```ts
@Component({
  selector: 'app-todo-row',
  template: `
    <button (click)="toggled.emit()">{{ todo().text }}</button>
    <button (click)="removed.emit(todo().id)">Remove</button>
  `,
})
export class TodoRow {
  readonly todo = input.required<Todo>();
  readonly toggled = output();
  readonly removed = output<string>();
}
```

```html
<app-todo-row [todo]="todo" (toggled)="toggle(todo.id)" (removed)="remove($event)" />
```

A component that uses another one lists it: `imports: [TodoRow]`. Copy an input into a signal only for a draft, for example in a form with a "Save" button. `linkedSignal(() => this.todo().text)` does that.

## Lists

Use `@for`, and say with `track` what stays the same in each row:

```html
<ul>
  @for (todo of todos.items(); track todo.id) {
    <li>{{ todo.text }}</li>
  } @empty {
    <li>Nothing to do</li>
  }
</ul>
```

A row keeps its elements and its state when others are added, removed or moved. Do not track the index. `$index`, `$first` and `$last` can be used in the row.

## Forms

`form()` from `@angular/forms/signals` connects fields with a signal, in both directions:

```ts
@Component({
  selector: 'app-new-todo',
  imports: [FormField],
  template: `
    <form (submit)="add($event)">
      <input [formField]="fields.text" />
      <button>Add</button>
    </form>
  `,
})
export class NewTodo {
  private readonly todos = inject(Todos);
  protected readonly model = signal({ text: '' });
  protected readonly fields = form(this.model);

  protected add(event: Event) {
    event.preventDefault();
    const todo = { id: crypto.randomUUID(), text: this.model().text, done: false };
    this.todos.items.update((items) => [...items, todo]);
    this.model.set({ text: '' });
  }
}
```

Without `preventDefault()`, the page reloads. A button that should not send the form needs `type="button"`. Without `form()`, give the field a name in the template: `<input #field [value]="text()" (input)="text.set(field.value)" />`. For a checkbox, use `[checked]` and `(change)`.

To reach an element, use `viewChild.required<ElementRef<HTMLInputElement>>('field')`, and then `this.input().nativeElement.focus()`.

## Timers and other things outside

Start them in the constructor, and stop them with `DestroyRef`. `host` listens for events of the window:

```ts
@Component({
  selector: 'app-clock',
  host: { '(window:focus)': 'now.set(newDate())' },
  template: `<time>{{ now().toLocaleTimeString() }}</time>`,
})
export class Clock {
  protected readonly newDate = () => new Date();
  protected readonly now = signal(new Date());

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
```

To run code when signals change, use `effect(() => { ... })` in a constructor. Do not use it to calculate state from other state.

## Load data

`resource()` loads again when its `params` change, and drops an older answer:

```ts
protected readonly user = resource({
  params: () => ({ id: this.id() }),
  loader: async ({ params, abortSignal }): Promise<User> => {
    const response = await fetch(`/api/users/${params.id}`, { signal: abortSignal });
    if (!response.ok) throw new Error('Could not load the user');
    return response.json();
  },
});
```

In the template, use `user.isLoading()`, `user.error()`, and `user.hasValue()` before `user.value()`. When `params` gives `undefined`, nothing is loaded. `user.reload()` tries again. With `fetch` in a method, make sure yourself that a slow, older answer does not replace a newer one.

## Save and undo

Angular has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```ts
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem('todos') ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

@Service()
export class Todos {
  readonly items = signal(load());

  constructor() {
    effect(() => {
      const text = JSON.stringify(this.items());
      try {
        localStorage.setItem('todos', text);
      } catch {
        // the storage is full
      }
    });
    window.addEventListener('storage', (event) => {
      if (event.key === 'todos') this.items.set(load());
    });
  }
}
```

For undo, keep two more signals, `past` and `future`. Each change makes a new array, so the old one can go into `past` as it is, and `future` gets empty.
