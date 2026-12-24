import { vi } from "vitest";
import { defineStore } from "../../../frameworks/remix/defineStore";
import { useJods } from "../../../frameworks/remix/useJods";
import { useJodsForm } from "../../../frameworks/remix/useJodsForm";
import { testForms } from "../formSuite";

// Remix 2 passes on the hooks of React Router
vi.mock("@remix-run/react", () => import("react-router"));

testForms({ defineStore, useJods, useJodsForm });
