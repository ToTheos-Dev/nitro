import { defineEventHandler } from "nitro/h3";

export default defineEventHandler((event) => event.url.pathname);
