import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {symphonyAnswerSkill} from "../lib/symphony-answer-skill";
test("runtime skill exactly matches canonical markdown",()=>assert.equal(symphonyAnswerSkill,readFileSync("skills/symphony-answer/SKILL.md","utf8")));
