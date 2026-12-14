import { Route, Routes } from "react-router";

import { AdminPage } from "@/pages/AdminPage";
import { BookingPage } from "@/pages/BookingPage";
import { HomePage } from "@/pages/HomePage";

export default function App() {
  return (
    <Routes>
      <Route element={<HomePage />} path="/" />
      <Route element={<BookingPage />} path="/book" />
      <Route element={<AdminPage />} path="/admin" />
    </Routes>
  );
}
