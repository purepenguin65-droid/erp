import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import DataInput from "./pages/DataInput";
import RawData from "./pages/RawData";
import Report from "./pages/Report";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DataInput />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="report" element={<Report />} />
        <Route path="raw-data" element={<RawData />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
