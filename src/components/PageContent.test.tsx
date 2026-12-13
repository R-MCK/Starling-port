import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PageContent } from "./PageContent";

it("frames a single flock with Ryan’s name, headline and contact link", () => {
  const {container} = render(<PageContent />);
  expect(screen.getByText("Ryan McKay")).toBeVisible();
  expect(screen.getByRole("heading", {level: 1})).toHaveTextContent("Many moving parts, working as one.");
  expect(screen.getByRole("link", {name: "Get in touch"})).toHaveAttribute("href", "mailto:r.mck.dev@proton.me");
  expect(screen.getByRole("button", {name: /murmuration/i})).toBeVisible();
  expect(container.querySelectorAll('[aria-hidden="true"] canvas')).toHaveLength(1);
  expect(screen.queryByRole("article")).toBeNull();
});
