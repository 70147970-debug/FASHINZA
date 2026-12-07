import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
// Schibsted Grotesk (variable weight): the one typeface for headings and text.
import "@fontsource-variable/schibsted-grotesk/wght.css";
import "./styles/globals.css";
import { createRouter } from "./router";

const router = createRouter();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
