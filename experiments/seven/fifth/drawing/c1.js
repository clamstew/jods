define("user-card", class extends JodsElement { static props = { user: null }; render({ user }) { return html`<b>${user ? user.name : "nobody"}</b>` } });
const s = store({ team: {} });
define("my-app", class extends JodsElement { render() { return html`<h1>Team</h1><user-card .user=${s.team.lead}></user-card>`}});
a.innerHTML = "<my-app></my-app>"; await tick(); const one = a.innerHTML; s.team.lead = { name: "Ann" }; await tick(); const two = a.innerHTML; delete s.team.lead; await tick(); return [one, two, a.innerHTML]
