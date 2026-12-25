# Sketch pad

Build a page where a carpenter makes a quick sketch for a customer, with the mouse.

**The paper** is a white area of 600 by 400 pixels. The page around it can be larger than the window, so the carpenter may have scrolled before drawing.

**Three tools:**

- **Pen**, at first. While the mouse button is down, a line follows the mouse. It has no gaps, also when the mouse is fast. A click without moving leaves a dot
- **Line.** A straight line from where the button was pressed to where it is released
- **Rectangle.** Only its four sides, from one corner to the opposite one. It can be drawn in every direction

What is being drawn is on the paper at once, not only after the button is released. While the mouse moves, a line or a rectangle changes with it, and only its last form stays.

If the mouse leaves the paper with the button down and comes back, drawing goes on. If the button is released outside of the paper, that ends the drawing too. The Escape key gives up what is being drawn, and it is gone.

**Color and width.** The carpenter chooses black (`#000000`), red (`#ff0000`) or blue (`#0000ff`), and thin (2 pixels) or thick (12 pixels). At first it is black and thin. A choice is for what is drawn next. What is on the paper stays as it is.

**Undo and redo** take back what was drawn and bring it again, one line, rectangle or dot at a time. "Clear" empties the paper. That can be undone too, in one step. The buttons are disabled when there is nothing to undo or to redo. After something new, nothing can be redone. Ctrl+Z and Ctrl+Y do the same as the buttons.

**Play** shows the customer how the sketch was made. The paper is empty at first, and then everything that is on it now comes back in the order in which it was drawn: the first after one second, and one more each second. At the end, the sketch is as before. While it plays, nothing can be drawn, and the buttons are disabled.

**Download** saves what is on the paper as a file `sketch.png`, 600 by 400 pixels, with a white background.

## Names for the elements

Use these elements, with exactly this text on the button or as the label:

| Element | Name |
| --- | --- |
| The paper, an element of your choice with the role `img` | `Sketch` |
| Radio buttons for the tool | `Pen`, `Line`, `Rectangle` |
| Radio buttons for the color | `Black`, `Red`, `Blue` |
| Radio buttons for the width | `Thin`, `Thick` |
| Buttons | `Undo`, `Redo`, `Clear`, `Play`, `Download` |
