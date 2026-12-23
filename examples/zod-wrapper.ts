/** Zod with jods: `j` is Zod's `z`. Docs: https://jods.run/zod-integration */
import { computed, json, store } from "jods";
import { j } from "jods/zod";

const User = j.object({
  name: j.string().min(2),
  email: j.email(),
  age: j.number().min(18).optional(),
});
type User = j.infer<typeof User>;

const user = store<User>({ name: "Pip", email: "pip@example.com" });
const errors = computed(() => {
  const result = User.safeParse(json(user));
  return result.success ? {} : j.flattenError(result.error).fieldErrors;
});

console.log(errors()); // {}
user.email = "not an address";
console.log(errors()); // { email: ["Invalid email address"] }
