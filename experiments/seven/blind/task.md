# A shared to-do list

Build a small web app in this folder. Several people have it open at the same time.

**What people can do**
- Type a task into a field and press Enter: it is added at the end of the list
- Tick a task, change its text right in the list, remove it
- Undo and Redo

**What has to be right**
1. What one person does shows on the screens of all others within a second, without a reload
2. When two people change different things at the same time, both changes stay. That counts for one task too: one person changes its text while the other one ticks it
3. Nobody is disturbed while typing: the focus and the text stay when others change something
4. The server can be away for a while. People go on working, also after a reload of the page, and nothing that they did gets lost. When the server is back, the page connects by itself within 15 seconds, and then everybody has everything
5. Undo takes back the last thing that this person did here, and never what others did. Redo does it again. A text that was typed in one go is one step
6. When the server process is killed and started again, the list is still there

**How it runs**
- `node server.js` in this folder serves the page and everything else. Port: the environment variable `PORT`. What it has to keep goes into the folder `DATA` (an environment variable with a path, the folder exists)
- If something has to be built, build it before you finish, and leave the result in the folder. The test starts only `node server.js`
- The test makes sure that the files of the page can be loaded while the server is away. You do not need a service worker

**What the test looks for in the page**
- `#new`: the text field for a new task. Enter adds it
- One `<li>` for each task, in order. In it an `input[type=checkbox]`, an `input[type=text]` with the text (each `input` event changes the task), and a `button.remove`. No other `<li>` on the page
- `#undo` and `#redo`: buttons, `disabled` when there is nothing to take back or to do again
- `#status`: its text is `online` or `offline`

People will review your code, so write no more than it needs. It does not have to look good.
