// What the bundler calls for JSX, and the types of the elements.

export type Node = {
  type: string; // "" is a group of elements, "#" a text
  props: Record<string, any>;
  key: string | number | object | undefined;
  /** Set when it is drawn: the key, or something for its place if it has none. */
  at: unknown;
  /** What is inside: first as it was written, then the nodes. A single text stays a text. */
  kids: any;
  /** `kids` is a list from the data, so each needs a key. */
  isList: boolean;
  dom: any;
  leave: (() => void) | void;
};
export type Child = Node | string | number | bigint | boolean | null | undefined | readonly Child[];
type Type = string | ((props: any) => Child);

export const Fragment = "";
export const node = (type: string, props: any, key: Node["key"], kids: any, isList = false): Node => ({
  type, props, key, at: undefined, kids, isList, dom: undefined, leave: undefined,
});

/** An element with several children. */
export const jsxs = (type: Type, props: any, key?: Node["key"]): Node =>
  typeof type === "function" ? node("", {}, key, [type(props)]) : node(type, props, key, props.children);

/** An element with one child, or none. */
export const jsx = (type: Type, props: any, key?: Node["key"]): Node =>
  typeof type === "function" ? node("", {}, key, [type(props)]) : node(type, props, key, [props.children]);

type Value = string | number | boolean | null | undefined;
type Handler<E, El> = (event: E & { currentTarget: El }) => unknown;
type Events<El> = {
  [K in keyof HTMLElementEventMap as `on${Capitalize<K>}`]?: Handler<HTMLElementEventMap[K], El>;
} & {
  onKeyDown?: Handler<KeyboardEvent, El>;
  onKeyUp?: Handler<KeyboardEvent, El>;
  onDblClick?: Handler<MouseEvent, El>;
  onPointerDown?: Handler<PointerEvent, El>;
  onPointerMove?: Handler<PointerEvent, El>;
  onPointerUp?: Handler<PointerEvent, El>;
};
type NotAttributes = "value" | "checked" | "innerHTML" | "outerHTML" | "textContent" | "innerText" | "outerText" | "className" | "style";
type FromDom<El> = {
  // A form has an index, so `string extends K` leaves that out.
  [K in keyof El as K extends NotAttributes ? never : string extends K ? never : K extends string ? (El[K] extends string | number | boolean | null ? K | Lowercase<K> : never) : never]?: Value;
};
type Common<El> = Events<El> & {
  children?: Child;
  class?: Value;
  className?: Value;
  style?: string | null | false;
  role?: Value;
  /** Called with the element when it is new. May give a function that is called when it goes. */
  ref?: (element: El) => void | (() => void);
};
type Bind<Type, T> = { type: Type; bind?: () => T };
type InputBind =
  | Bind<"checkbox", boolean>
  | Bind<"number" | "range", number | null>
  | Bind<"file", never>
  | { type?: Exclude<string, "checkbox" | "number" | "range" | "file">; bind?: () => string | null };
type Special = {
  input: Omit<FromDom<HTMLInputElement>, "type"> & InputBind & { value?: Value; checked?: boolean; list?: string };
  select: FromDom<HTMLSelectElement> & { value?: Value; bind?: () => string | null };
  textarea: FromDom<HTMLTextAreaElement> & { value?: Value; bind?: () => string | null };
  label: FromDom<HTMLLabelElement> & { for?: string };
  output: FromDom<HTMLOutputElement> & { for?: string };
  option: FromDom<HTMLOptionElement> & { value?: Value };
  button: FromDom<HTMLButtonElement> & { value?: Value };
  progress: FromDom<HTMLProgressElement> & { value?: Value };
};

export namespace JSX {
  export type Element = Node;
  export type ElementType = Type;
  export interface ElementChildrenAttribute {
    children: {};
  }
  export interface IntrinsicAttributes {
    key?: string | number | object;
  }
  export type IntrinsicElements = {
    [K in keyof HTMLElementTagNameMap]: Common<HTMLElementTagNameMap[K]> &
      IntrinsicAttributes &
      (K extends keyof Special ? Special[K] : FromDom<HTMLElementTagNameMap[K]>);
  } & {
    [K in Exclude<keyof SVGElementTagNameMap, keyof HTMLElementTagNameMap>]: IntrinsicAttributes & Record<string, any>;
  } & { [custom: `${string}-${string}`]: IntrinsicAttributes & Record<string, any> };
}
