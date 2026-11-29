export const httpErr = (status: number, message: string) => Object.assign(new Error(message), { status });
