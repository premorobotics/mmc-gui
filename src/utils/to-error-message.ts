export const toErrorMessage = (e: unknown) => {
  if (e instanceof Error) {
    return {
      name: e.name,
      description: e.message,
    };
  } else {
    return null;
  }
};
