// One part that grows in five steps, written in each form. use: how a page shows it, open: how a page opens it
export const steps = ["shows a user", "reads a store", "opens on a click", "closes on Escape", "a page calls open()"];
export const forms = {
  "class": {
    use: "<user-card .user=${user}></user-card>", open: "document.querySelectorAll('user-card')[i].open()",
    code: [
`class UserCard extends JodsElement {
  static props = { user: null };
  render({ user }) {
    return html\`<b>\${user?.name}</b>\`;
  }
}
UserCard.define("user-card");`,
`class UserCard extends JodsElement {
  static props = { user: null };
  render({ user }) {
    return html\`<b>\${user?.name}</b> \${team.online.includes(user?.id) && html\`<i>online</i>\`}\`;
  }
}
UserCard.define("user-card");`,
`class UserCard extends JodsElement {
  static props = { user: null };
  state = store({ open: false });
  render({ user, state }) {
    return html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
  }
}
UserCard.define("user-card");`,
`class UserCard extends JodsElement {
  static props = { user: null };
  state = store({ open: false });
  onconnect() {
    document.addEventListener("keydown", (e) => e.key === "Escape" && (this.state.open = false), { signal: this.signal });
  }
  render({ user, state }) {
    return html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
  }
}
UserCard.define("user-card");`,
`class UserCard extends JodsElement {
  static props = { user: null };
  state = store({ open: false });
  open() {
    this.state.open = true;
  }
  onconnect() {
    document.addEventListener("keydown", (e) => e.key === "Escape" && (this.state.open = false), { signal: this.signal });
  }
  render({ user, state }) {
    return html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
  }
}
UserCard.define("user-card");`],
  },
  "short, then a class": {
    use: "<user-card .user=${user}></user-card>", open: "document.querySelectorAll('user-card')[i].open()",
    code: [
`short("user-card", { user: null }, ({ user }) => html\`<b>\${user?.name}</b>\`);`,
`short("user-card", { user: null }, ({ user }) =>
  html\`<b>\${user?.name}</b> \${team.online.includes(user?.id) && html\`<i>online</i>\`}\`,
);`, "class", "class", "class"],
  },
  "short that grows": {
    use: "<user-card .user=${user}></user-card>", open: "document.querySelectorAll('user-card')[i].open()",
    code: [
`grows("user-card", { user: null }, ({ user }) => html\`<b>\${user?.name}</b>\`);`,
`grows("user-card", { user: null }, ({ user }) =>
  html\`<b>\${user?.name}</b> \${team.online.includes(user?.id) && html\`<i>online</i>\`}\`,
);`,
`grows("user-card", { user: null }, () => {
  const state = store({ open: false });
  return ({ user }) =>
    html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
});`,
`grows("user-card", { user: null }, (el) => {
  const state = store({ open: false });
  el.onconnect = () =>
    document.addEventListener("keydown", (e) => e.key === "Escape" && (state.open = false), { signal: el.signal });
  return ({ user }) =>
    html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
});`,
`grows("user-card", { user: null }, (el) => {
  const state = store({ open: false });
  el.open = () => (state.open = true);
  el.onconnect = () =>
    document.addEventListener("keydown", (e) => e.key === "Escape" && (state.open = false), { signal: el.signal });
  return ({ user }) =>
    html\`<button @click=\${() => (state.open = !state.open)}>\${user?.name}</button>
      \${team.online.includes(user?.id) && html\`<i>online</i>\`}
      \${state.open && html\`<p>\${user?.about}</p>\`}\`;
});`],
  },
  "plain function": {
    use: "${userCard(user)}", open: "(cards.open[team.users[i].id] = true)",
    code: [
`const userCard = (user) => html\`<b>\${user.name}</b>\`;`,
`const userCard = (user) => html\`<b>\${user.name}</b> \${team.online.includes(user.id) && html\`<i>online</i>\`}\`;`,
`const cards = store({ open: {} });
const userCard = ({ id, name, about }) =>
  html\`<button @click=\${() => (cards.open[id] = !cards.open[id])}>\${name}</button>
    \${team.online.includes(id) && html\`<i>online</i>\`}
    \${cards.open[id] && html\`<p>\${about}</p>\`}\`;`,
`const cards = store({ open: {} });
document.addEventListener("keydown", (e) => e.key === "Escape" && (cards.open = {}));
const userCard = ({ id, name, about }) =>
  html\`<button @click=\${() => (cards.open[id] = !cards.open[id])}>\${name}</button>
    \${team.online.includes(id) && html\`<i>online</i>\`}
    \${cards.open[id] && html\`<p>\${about}</p>\`}\`;`, "same"],
  },
};
for (const f of Object.values(forms)) f.code = f.code.map((c, i, all) => (c === "class" ? forms.class.code[i] : c === "same" ? all[i - 1] : c));
