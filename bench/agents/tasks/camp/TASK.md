# Summer camp sign-up

Build a page where a parent signs up a child for a week at a summer camp. The server's API is described in `API.md`. `npm run dev` answers it with sample data.

The form has four steps: Child, Camp, Contact, Check. The page shows one step at a time, and a line says which one: `Step 2 of 4`.

**Next and Back.** "Next" checks the fields of this step. If all are right, the next step comes. If not, each wrong field gets its message, and the first wrong field has the focus. The Enter key in a text field does the same as "Next". "Back" goes one step back and checks nothing. What was typed or chosen in a step, right or wrong, is still there when the parent comes back to it.

**Messages.** A step shows no message before the first "Next". A message goes away as soon as its field is right, without another "Next". The others stay.

**Child.** The name must not be blank. The age is a whole number from 6 to 17.

**Camp.** The parent chooses a week and an activity. At first none is chosen. Painting and Swimming are for everyone, Climbing is from age 10, and Sailing from age 12. An activity that is not for the child's age cannot be chosen. Only for Sailing there is a checkbox that says that the child can swim, and it must be ticked. When the parent goes back and changes the age, the activity stays chosen if it is possible for the new age. If not, none is chosen.

**Contact.** The email address needs an `@` with something before and after it. The parent also chooses how to be reached: by email, as at first, or by phone. Only for "By phone" there is a field for the number. It needs at least 7 digits, and spaces are fine. The number is still there after switching to "By email" and back.

**Check.** This step has one line for each answer: `Name: Ada`, `Age: 12`, `Week: July 12`, `Activity: Sailing`, `Email address: ada@example.com`, and only for "By phone" also `Phone number: 555 010 234`. Three buttons lead back to the other steps. From there the parent goes on step by step.

**Send.** This step has "Send" instead of "Next". The button is disabled while the form is being sent. If the server takes it, the page shows the number from the server, and instead of the form a button for another child. That starts a new form at the first step: child and camp are empty, but the contact is still filled in.

If the server does not take it, nothing is lost, and the parent can send again. If the answer names a field, the page goes to the step with this field and shows the server's text as its message, until the field is changed. If not, the page stays at this step and shows the server's text, or `Could not send. Please try again.` if there is none, until the next try.

## Names for the elements

Some parents use a screen reader. So use these elements, with exactly this text on the button or as the label of the field. The messages are text at their field:

| Element | Name | Message |
| --- | --- | --- |
| Text field | `Name` | `Please enter a name` |
| Number field | `Age` | `Please enter an age from 6 to 17` |
| Radio buttons | `July 5`, `July 12`, `July 19` | `Please choose a week` |
| Drop-down list, a `<select>` | `Activity` | `Please choose an activity` |
| Checkbox | `Can swim 200 metres` | `Sailing is only for children who can swim` |
| Text field | `Email address` | `Please enter an email address` |
| Radio buttons | `By email`, `By phone` | |
| Text field | `Phone number` | `Please enter a phone number` |
| Buttons | `Next`, `Back`, `Send` | |
| Buttons in "Check" | `Change child`, `Change camp`, `Change contact` | |
| Button after sending | `Sign up another child` | |
