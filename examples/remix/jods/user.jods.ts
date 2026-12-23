import { defineStore, j } from "../../../src/remix";
import { userRecord } from "./fake.db";

// Define a schema for our user data
const userSchema = j.object({
  id: j.string().optional(),
  name: j.string().min(2),
  email: j.string().email(),
  role: j.enum(["admin", "user", "guest"]).default("user"),
  preferences: j.object({
    theme: j.enum(["light", "dark", "system"]).default("system"),
    notifications: j.boolean().default(true),
  }),
  lastLogin: j.string().optional(),
});

const savedUser = userRecord<any>("user");

// Create the store with type safety using inferred type
export const user = defineStore({
  name: "user",
  schema: userSchema,
  defaults: {
    name: "Guest User",
    email: "guest@example.com",
    role: "guest",
    preferences: {
      theme: "system",
      notifications: true,
    },
  },
  // Server-side handlers for form submissions
  handlers: {
    async updateProfile({ current, form, request }) {
      // Update user profile with form data
      return savedUser.set(request, {
        ...current,
        name: (form.get("name") as string) || current.name,
        email: (form.get("email") as string) || current.email,
      });
    },

    async updateTheme({ current, form, request }) {
      const theme = form.get("theme") as "light" | "dark" | "system";

      // Only update the theme preference, demonstrating fine-grained reactivity
      return savedUser.set(request, {
        ...current,
        preferences: {
          ...current.preferences,
          theme,
        },
      });
    },

    async toggleNotifications({ current, request }) {
      // Toggle the notification preference
      return savedUser.set(request, {
        ...current,
        preferences: {
          ...current.preferences,
          notifications: !current.preferences.notifications,
        },
      });
    },
  },
  // Optional server-side loader
  loader: async ({ request }) => {
    // What this user saved, or sample data on the first visit
    const user = savedUser.get(request) ?? {
      name: "Pip Hazel",
      email: "pip.hazel@acorn.cache",
      role: "user" as const,
      preferences: {
        theme: "light" as const,
        notifications: true,
      },
    };
    return { ...user, lastLogin: new Date().toISOString() };
  },
});
