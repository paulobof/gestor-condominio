import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { LoginPromptProvider } from '@/features/auth/LoginPromptProvider';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterMasterPage } from '@/features/auth/pages/RegisterMasterPage';
import { PendingApprovalPage } from '@/features/auth/pages/PendingApprovalPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { PrivacyPage } from '@/features/privacy/pages/PrivacyPage';
import { AboutPage } from '@/features/about/pages/AboutPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Shell } from '@/components/layout/Shell';
import { PublicShell } from '@/components/layout/PublicShell';
import { PendingRegistrationsPage } from '@/features/admin/pages/PendingRegistrationsPage';
import { ClassifiedsListPage } from '@/features/classifieds/pages/ClassifiedsListPage';
import { ClassifiedDetailPage } from '@/features/classifieds/pages/ClassifiedDetailPage';
import { ClassifiedFormPage } from '@/features/classifieds/pages/ClassifiedFormPage';
import { RecommendationsListPage } from '@/features/recommendations/pages/RecommendationsListPage';
import { RecommendationDetailPage } from '@/features/recommendations/pages/RecommendationDetailPage';
import { RecommendationFormPage } from '@/features/recommendations/pages/RecommendationFormPage';
import { AnnouncementsListPage } from '@/features/announcements/pages/AnnouncementsListPage';
import { AnnouncementDetailPage } from '@/features/announcements/pages/AnnouncementDetailPage';
import { AnnouncementFormPage } from '@/features/announcements/pages/AnnouncementFormPage';
import { FaqPage } from '@/features/faq/pages/FaqPage';
import { FaqAdminPage } from '@/features/faq/pages/FaqAdminPage';
import { InfoPage } from '@/features/generalinfo/pages/InfoPage';
import { InfoAdminPage } from '@/features/generalinfo/pages/InfoAdminPage';
import { AccessManagementPage } from '@/features/access/pages/AccessManagementPage';
import { MyUnitMembersPage } from '@/features/units/pages/MyUnitMembersPage';
import { NpsPage } from '@/features/nps/pages/NpsPage';
import { ParkingRentalsListPage } from '@/features/parking-rentals/pages/ParkingRentalsListPage';
import { ComplaintsPage } from '@/features/complaints/pages/ComplaintsPage';
import { LegacyComplaintsRedirect } from '@/features/complaints/components/LegacyComplaintsRedirect';
import { ComplaintFormPage } from '@/features/complaints/pages/ComplaintFormPage';
import { ComplaintDetailPage } from '@/features/complaints/pages/ComplaintDetailPage';
import { ComplaintsAdminPage } from '@/features/complaints/pages/ComplaintsAdminPage';
import { ComplaintAdminDetailPage } from '@/features/complaints/pages/ComplaintAdminDetailPage';
import { ComplaintForwardPage } from '@/features/complaints/pages/ComplaintForwardPage';
import { ComplaintCatalogPage } from '@/features/complaints/pages/ComplaintCatalogPage';
import { SyndicComplaintsPage } from '@/features/complaints/pages/SyndicComplaintsPage';
import { SyndicComplaintDetailPage } from '@/features/complaints/pages/SyndicComplaintDetailPage';
import { ParkingRentalDetailPage } from '@/features/parking-rentals/pages/ParkingRentalDetailPage';
import { ParkingRentalFormPage } from '@/features/parking-rentals/pages/ParkingRentalFormPage';
import { DocumentsPage } from '@/features/documents/pages/DocumentsPage';
import { MyProfilePage } from '@/features/profile/pages/MyProfilePage';
import { PollsPage } from '@/features/polls/pages/PollsPage';
import { PollDetailPage } from '@/features/polls/pages/PollDetailPage';
import { PollsAdminPage } from '@/features/polls/pages/PollsAdminPage';
import { PollFormPage } from '@/features/polls/pages/PollFormPage';
import { PollAdminDetailPage } from '@/features/polls/pages/PollAdminDetailPage';
import App from './App';

/**
 * Casca invisivel acima de todas as rotas. O popup de entrada precisa estar disponivel tanto para
 * as telas publicas quanto para o ProtectedRoute — que pede a conta antes de qualquer casca
 * montar — para que TODO pedido de login seja popup, nunca um desvio para a tela de senha.
 */
function LoginPromptLayout() {
  return (
    <LoginPromptProvider>
      <Outlet />
    </LoginPromptProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <LoginPromptLayout />,
    children: [
      {
        // Casca pública: aviso de app independente (LGPD) fixo no topo das telas sem login.
        element: <PublicShell />,
        children: [
          { path: '/sobre', element: <AboutPage /> },
          { path: '/login', element: <LoginPage /> },
          { path: '/register-master', element: <RegisterMasterPage /> },
          { path: '/pending-approval', element: <PendingApprovalPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/reset', element: <ResetPasswordPage /> },
        ],
      },
      {
        // Leitura do conteudo do condominio: aberta a visitante (decisao do controlador dos dados,
        // 2026-08-25). Mesma casca do app; o Shell se vira sem usuario e oferece "Entrar".
        element: <Shell />,
        children: [
          { path: '/', element: <App /> },
          { path: '/informacoes', element: <InfoPage /> },
          { path: '/indicacoes', element: <RecommendationsListPage /> },
          { path: '/indicacoes/:id', element: <RecommendationDetailPage /> },
          { path: '/classificados', element: <ClassifiedsListPage /> },
          { path: '/classificados/:id', element: <ClassifiedDetailPage /> },
          { path: '/privacidade', element: <PrivacyPage /> },
        ],
      },
      {
        // Casca autenticada: escrita, area da unidade, admin e dados pessoais.
        element: (
          <ProtectedRoute>
            <Shell />
          </ProtectedRoute>
        ),
        children: [
          { path: '/avisos', element: <AnnouncementsListPage /> },
          { path: '/avisos/:id', element: <AnnouncementDetailPage /> },
          { path: '/faq', element: <FaqPage /> },
          { path: '/documentos', element: <DocumentsPage /> },
          { path: '/admin/registrations', element: <PendingRegistrationsPage /> },
          { path: '/admin/acessos', element: <AccessManagementPage /> },
          { path: '/classificados/novo', element: <ClassifiedFormPage /> },
          { path: '/classificados/:id/editar', element: <ClassifiedFormPage /> },
          { path: '/indicacoes/nova', element: <RecommendationFormPage /> },
          { path: '/indicacoes/:id/editar', element: <RecommendationFormPage /> },
          { path: '/avisos/novo', element: <AnnouncementFormPage /> },
          { path: '/avisos/:id/editar', element: <AnnouncementFormPage /> },
          { path: '/informacoes/gerenciar', element: <InfoAdminPage /> },
          { path: '/faq/gerenciar', element: <FaqAdminPage /> },
          { path: '/minha-unidade/moradores', element: <MyUnitMembersPage /> },
          { path: '/meu-cadastro', element: <MyProfilePage /> },
          { path: '/vagas/aluguel', element: <ParkingRentalsListPage /> },
          { path: '/vagas/aluguel/novo', element: <ParkingRentalFormPage /> },
          { path: '/vagas/aluguel/:id', element: <ParkingRentalDetailPage /> },
          { path: '/vagas/aluguel/:id/editar', element: <ParkingRentalFormPage /> },
          { path: '/reclamacoes', element: <ComplaintsPage /> },
          { path: '/reclamacoes/nova', element: <ComplaintFormPage /> },
          { path: '/reclamacoes/:id', element: <ComplaintDetailPage /> },
          { path: '/reclamacoes/:id/editar', element: <ComplaintFormPage /> },
          { path: '/enquetes', element: <PollsPage /> },
          { path: '/enquetes/:id', element: <PollDetailPage /> },
          { path: '/admin/enquetes', element: <PollsAdminPage /> },
          { path: '/admin/enquetes/nova', element: <PollFormPage /> },
          { path: '/admin/enquetes/:id', element: <PollAdminDetailPage /> },
          { path: '/admin/enquetes/:id/editar', element: <PollFormPage /> },
          { path: '/avaliacao', element: <NpsPage /> },
          { path: '/admin/reclamacoes', element: <ComplaintsAdminPage /> },
          { path: '/admin/reclamacoes/encaminhar', element: <ComplaintForwardPage /> },
          {
            path: '/admin/reclamacoes/catalogo',
            element: <ComplaintCatalogPage section="types" />,
          },
          {
            path: '/admin/reclamacoes/catalogo/locais',
            element: <ComplaintCatalogPage section="locations" />,
          },
          { path: '/admin/reclamacoes/:id', element: <ComplaintAdminDetailPage /> },
          { path: '/sindica/reclamacoes', element: <SyndicComplaintsPage /> },
          { path: '/sindica/reclamacoes/:id', element: <SyndicComplaintDetailPage /> },
          // Endereços antigos (feature se chamava "Chamados"): mantém favoritos funcionando.
          { path: '/chamados/*', element: <LegacyComplaintsRedirect /> },
          { path: '/admin/chamados/*', element: <LegacyComplaintsRedirect /> },
        ],
      },
    ],
  },
]);

/** Chama `callback` depois de cada troca de tela. */
export function onRouteChange(callback: () => void) {
  let current = router.state.location;
  router.subscribe(({ location }) => {
    if (location === current) return;
    current = location;
    callback();
  });
}

export function AppRouter() {
  return <RouterProvider router={router} />;
}
