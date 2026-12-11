import type { Metadata } from "next";
import { getT } from "./server";

/** generateMetadata helper: translated page title. */
export const titled = (title: string) => async (): Promise<Metadata> => ({ title: (await getT()).t(title) });
