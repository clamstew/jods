import { JodsElement } from "jods/element";
/** Short: a function that returns html. */
export const short = (tag, props, render) => (class extends JodsElement { static props = props; render() { return render(this); } }).define(tag);
/** Grows: the same, and when the function returns a function, that one draws and the first ran once for this element. */
export const grows = (tag, props, fn) =>
  (class extends JodsElement {
    static props = props;
    render() {
      const v = fn(this);
      if (typeof v !== "function") return v;
      this.render = () => v(this);
      this.onconnect?.();
      return v(this);
    }
  }).define(tag);
