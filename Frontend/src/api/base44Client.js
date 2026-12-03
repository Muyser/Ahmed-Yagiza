// src/api/base44Client.js
const emptyEntity = new Proxy(
  {},
  {
    get() {
      return {
        list: async () => [],
        filter: async () => [],
        get: async () => null,
        create: async (data) => data,
        update: async (_id, data) => data,
        delete: async () => ({ success: true }),
        subscribe: () => () => {},
      };
    },
  }
);

export const base44 = {
  entities: emptyEntity,
  auth: {
    me: async () => null,
    isAuthenticated: async () => false,
    logout: () => {},
    redirectToLogin: () => {},
  },
  appLogs: {
    logUserInApp: async () => {},
  },
  integrations: {
    Core: {
      InvokeLLM: async () => null,
      SendEmail: async () => null,
      UploadFile: async () => null,
    },
  },
};