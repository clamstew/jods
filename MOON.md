# edit-core: an edit form with only `value=` and `key`, on the small core

**Idea.** The two changes of `claude/moon-edit-form`, written for the small core of `claude/moon-rowfn`. `value=`, `?checked=` and `?selected=` follow the store until someone types. A changed `key` on any element of a template makes that element again.

**Run:** `bash experiments/edit-form/build-core.sh /tmp/ef && node experiments/edit-form/cases.cjs /tmp/ef "ek value="`

**Result.** +343 B (7,534 instead of 7,191 for the table app), no difference in speed. 21 of 22 Chrome cases.

**What is missing.** The case with `static hydrate`: text that was typed before the first change is lost. The three rules of today fail there too on this core. The test "keeps key on non-root elements" fails on purpose.
