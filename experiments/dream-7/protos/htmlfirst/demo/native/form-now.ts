const form = store({ email: "", people: "", touched: { email: false, people: false } });
const errors = computed(() => ({
  email: /^\S+@\S+$/.test(form.email) ? "" : "Please enter an email address",
  people: Number(form.people) >= 1 && Number(form.people) <= 8 ? "" : "Please enter 1 to 8 people",
}));

class BookForm extends JodsElement {
  submit() {
    form.touched = { email: true, people: true };
    if (!errors().email && !errors().people) book(form.email, Number(form.people));
  }

  render() {
    return html`
      <form novalidate @submit=${() => this.submit()}>
        <input
          aria-label="Email"
          .value=${form.email}
          @input=${(event: Event) => (form.email = value(event))}
          @blur=${() => (form.touched.email = true)}
        />
        ${form.touched.email && errors().email && html`<p class="error">${errors().email}</p>`}
        <input
          aria-label="People"
          .value=${form.people}
          @input=${(event: Event) => (form.people = value(event))}
          @blur=${() => (form.touched.people = true)}
        />
        ${form.touched.people && errors().people && html`<p class="error">${errors().people}</p>`}
        <button>Book</button>
      </form>
    `;
  }
}
BookForm.define("book-form");
