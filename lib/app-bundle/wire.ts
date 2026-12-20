/**
 * How the phone app sends a server action's arguments to /api/app: one
 * multipart body. Plain values go as JSON; a FormData argument (the forms'
 * own fields, files included) goes as its entries under "<index>:<key>",
 * with {"$form": index} in its place.
 */
export function encodeArgs(name: string, args: unknown[]): FormData {
  const body = new FormData();
  body.set("name", name);
  const plain = args.map((arg, index) => {
    if (!(arg instanceof FormData)) return arg;
    for (const [key, value] of arg.entries()) body.append(`${index}:${key}`, value);
    return { $form: index };
  });
  body.set("args", JSON.stringify(plain));
  return body;
}

export function decodeArgs(body: FormData): unknown[] {
  const plain = JSON.parse(String(body.get("args") ?? "[]")) as unknown[];
  return plain.map((arg) => {
    const index = (arg as { $form?: unknown } | null)?.$form;
    if (typeof index !== "number") return arg;
    const form = new FormData();
    const prefix = `${index}:`;
    for (const [key, value] of body.entries()) if (key.startsWith(prefix)) form.append(key.slice(prefix.length), value);
    return form;
  });
}
