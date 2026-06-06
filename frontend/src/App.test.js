import { render, screen } from "@testing-library/react";
import App from "./App";

jest.mock("./hooks/useAuthUser", () => ({
  useAuthUser: () => ({
    isAuthenticated: false,
    isLoading: false,
    login: jest.fn(),
    register: jest.fn(),
  }),
}));

test("renders auth page when not authenticated", () => {
  render(<App />);
  expect(screen.getByText(/P2P Chat/i)).toBeInTheDocument();
});
