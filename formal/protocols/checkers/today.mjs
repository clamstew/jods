// The rules that describe the code as it is today, one object per model.
// Every checker reads them from here. When the code changes, change the rule
// here: the replays fail until the two agree.
//
// JODS_MODEL='{"Rule":false}' overrides rules for one run, to check a fix
// before changing anything here.
const RULES = {
  SyncPeers: { ResendOnOpen: true, SnapshotReset: false, ShallowMerge: false, SendLatest: true, EchoGuard: true, FilterOut: true, FilterIn: true },
  SyncList: { CloseGaps: true, Shrink: true },
  PersistSync: { SendTaken: true, TakeFromTabs: false },
  PersistVersions: { BackUpOther: true },
  PersistTabs: { CancelOnStop: false, LoadMerges: true, SaveOnSubscribe: true, SkipUnchanged: true, FlushOnStop: true, OneAtATime: true, KeepUnsaved: true, AbsorbAnswers: true, NotesEqual: true },
};

const override = JSON.parse(process.env.JODS_MODEL || "{}");
for (const rule of Object.keys(override))
  if (!Object.values(RULES).some((rules) => rule in rules)) {
    console.error(`JODS_MODEL: no model has a rule named ${rule}`);
    process.exit(1);
  }

export function today(module) {
  const rules = { ...RULES[module] };
  for (const rule of Object.keys(rules)) if (rule in override) rules[rule] = override[rule];
  return rules;
}

/** A model that is wrong in one rule: today's rule, turned around. */
export function wrong(module, rule, constants) {
  return [`${rule} = ${!today(module)[rule]}`, { ...constants, [rule]: !today(module)[rule] }];
}
