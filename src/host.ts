import type { DriverCommandIssuer, DriverModule } from "@drawdy/driver-protocol";
import { textBox, type Tone } from "./textBox";

/**
 * What every part of the driver shares: the command channel to Drawdy, the id
 * generator, the busy flag, and `note` (a status text box on the board).
 */

let issue: DriverCommandIssuer;
let makeId: () => string;
let driverId: string;
let requestSeq = 0;
let busy = false;

/** Keep what Drawdy hands the driver when it starts (see `activate`). */
export function initHost(ctx: Parameters<DriverModule["activate"]>[0]) {
    issue = ctx.issueCommand;
    makeId = ctx.generateId;
    driverId = ctx.manifest.driverId;
}

export const generateId = () => makeId();

export const isBusy = () => busy;
export const setBusy = (v: boolean) => { busy = v; };

const nextRequestId = () => String(requestSeq++);

/** Issue a command and return the error message, or null on success. */
export async function run(
    type: string,
    req: unknown
): Promise<{ error: string | null; value: any }> {
    const r: any = await issue({
        type,
        driverId,
        requestId: nextRequestId(),
        req,
    } as any);
    const err = r?.res?.error;
    return {
        error: err ? `${err.type}: ${err.message ?? ""}` : null,
        value: r?.res?.value,
    };
}

/** Put a short status note on the board (errors, hints). */
export async function note(text: string, x: number, y: number, tone: Tone = "amber") {
    // a filled text box sized to its text (OUT-50)
    await run("command:scene:add-drawdy-elements", {
        elements: [
            textBox({
                id: generateId(),
                x,
                y,
                width: 320,
                text,
                fontSize: 14,
                tone,
            }),
        ],
    });
}
