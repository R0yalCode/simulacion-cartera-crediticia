import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppLayout } from "./layouts/AppLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { CarterasPage } from "./pages/CarterasPage";
import { ModelosPage } from "./pages/ModelosPage";
import { ValidacionPage } from "./pages/ValidacionPage";
import { SimulacionPage } from "./pages/SimulacionPage";
import { ResultadosPage } from "./pages/ResultadosPage";
import { HistorialPage } from "./pages/HistorialPage";
import { ComparacionPage } from "./pages/ComparacionPage";
import { Alerta } from "./components/Alerta";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="carteras" element={<CarterasPage />} />
          <Route path="modelos" element={<ModelosPage />} />
          <Route path="validacion" element={<ValidacionPage />} />
          <Route path="simulacion" element={<SimulacionPage />} />
          <Route path="resultados/:id" element={<ResultadosPage />} />
          <Route path="historial" element={<HistorialPage />} />
          <Route path="comparacion" element={<ComparacionPage />} />
          <Route path="*" element={<Alerta tipo="advertencia" titulo="Página no encontrada">Revise la dirección o use el menú lateral.</Alerta>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
