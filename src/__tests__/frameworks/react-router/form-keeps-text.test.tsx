import { defineStore } from "../../../frameworks/react-router/defineStore";
import { useJods } from "../../../frameworks/react-router/useJods";
import { useJodsForm } from "../../../frameworks/react-router/useJodsForm";
import { testForms } from "../formSuite";

testForms({ defineStore, useJods, useJodsForm });
