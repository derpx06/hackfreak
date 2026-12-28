/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    design?: string | undefined;
    /** set only when sign-in is configured and the session cookie is good */
    user?: import("../../src/teams.ts").User | undefined;
  }
}
