import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { LoginPromptProvider } from '@/features/auth/LoginPromptProvider';
import { REQUIRES_ACCOUNT, SessionExpiredPrompt } from '@/features/auth/SessionExpiredPrompt';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Shell } from '@/components/layout/Shell';
import { PublicShell } from '@/components/layout/PublicShell';
import { lazyPage } from '@/components/routing/lazyPage';
import { RouteError } from '@/components/routing/RouteError';
import App from './App';

// Home e login ficam no chunk principal; as demais telas são baixadas ao abrir a rota.
const RegisterMasterPage = lazyPage(
  () => import('@/features/auth/pages/RegisterMasterPage'),
  (m) => m.RegisterMasterPage
);
const PendingApprovalPage = lazyPage(
  () => import('@/features/auth/pages/PendingApprovalPage'),
  (m) => m.PendingApprovalPage
);
const ForgotPasswordPage = lazyPage(
  () => import('@/features/auth/pages/ForgotPasswordPage'),
  (m) => m.ForgotPasswordPage
);
const ResetPasswordPage = lazyPage(
  () => import('@/features/auth/pages/ResetPasswordPage'),
  (m) => m.ResetPasswordPage
);
const PrivacyPage = lazyPage(
  () => import('@/features/privacy/pages/PrivacyPage'),
  (m) => m.PrivacyPage
);
const AboutPage = lazyPage(
  () => import('@/features/about/pages/AboutPage'),
  (m) => m.AboutPage
);
const PendingRegistrationsPage = lazyPage(
  () => import('@/features/admin/pages/PendingRegistrationsPage'),
  (m) => m.PendingRegistrationsPage
);
const ClassifiedsListPage = lazyPage(
  () => import('@/features/classifieds/pages/ClassifiedsListPage'),
  (m) => m.ClassifiedsListPage
);
const ClassifiedDetailPage = lazyPage(
  () => import('@/features/classifieds/pages/ClassifiedDetailPage'),
  (m) => m.ClassifiedDetailPage
);
const ClassifiedFormPage = lazyPage(
  () => import('@/features/classifieds/pages/ClassifiedFormPage'),
  (m) => m.ClassifiedFormPage
);
const RecommendationsListPage = lazyPage(
  () => import('@/features/recommendations/pages/RecommendationsListPage'),
  (m) => m.RecommendationsListPage
);
const RecommendationDetailPage = lazyPage(
  () => import('@/features/recommendations/pages/RecommendationDetailPage'),
  (m) => m.RecommendationDetailPage
);
const RecommendationFormPage = lazyPage(
  () => import('@/features/recommendations/pages/RecommendationFormPage'),
  (m) => m.RecommendationFormPage
);
const AnnouncementsListPage = lazyPage(
  () => import('@/features/announcements/pages/AnnouncementsListPage'),
  (m) => m.AnnouncementsListPage
);
const AnnouncementDetailPage = lazyPage(
  () => import('@/features/announcements/pages/AnnouncementDetailPage'),
  (m) => m.AnnouncementDetailPage
);
const AnnouncementFormPage = lazyPage(
  () => import('@/features/announcements/pages/AnnouncementFormPage'),
  (m) => m.AnnouncementFormPage
);
const FaqPage = lazyPage(
  () => import('@/features/faq/pages/FaqPage'),
  (m) => m.FaqPage
);
const FaqAdminPage = lazyPage(
  () => import('@/features/faq/pages/FaqAdminPage'),
  (m) => m.FaqAdminPage
);
const InfoPage = lazyPage(
  () => import('@/features/generalinfo/pages/InfoPage'),
  (m) => m.InfoPage
);
const InfoAdminPage = lazyPage(
  () => import('@/features/generalinfo/pages/InfoAdminPage'),
  (m) => m.InfoAdminPage
);
const AccessManagementPage = lazyPage(
  () => import('@/features/access/pages/AccessManagementPage'),
  (m) => m.AccessManagementPage
);
const MyUnitMembersPage = lazyPage(
  () => import('@/features/units/pages/MyUnitMembersPage'),
  (m) => m.MyUnitMembersPage
);
const NpsPage = lazyPage(
  () => import('@/features/nps/pages/NpsPage'),
  (m) => m.NpsPage
);
const ParkingRentalsListPage = lazyPage(
  () => import('@/features/parking-rentals/pages/ParkingRentalsListPage'),
  (m) => m.ParkingRentalsListPage
);
const ComplaintsPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintsPage'),
  (m) => m.ComplaintsPage
);
const LegacyComplaintsRedirect = lazyPage(
  () => import('@/features/complaints/components/LegacyComplaintsRedirect'),
  (m) => m.LegacyComplaintsRedirect
);
const ComplaintFormPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintFormPage'),
  (m) => m.ComplaintFormPage
);
const ComplaintDetailPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintDetailPage'),
  (m) => m.ComplaintDetailPage
);
const ComplaintsAdminPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintsAdminPage'),
  (m) => m.ComplaintsAdminPage
);
const ComplaintAdminDetailPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintAdminDetailPage'),
  (m) => m.ComplaintAdminDetailPage
);
const ComplaintForwardPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintForwardPage'),
  (m) => m.ComplaintForwardPage
);
const ComplaintCatalogPage = lazyPage(
  () => import('@/features/complaints/pages/ComplaintCatalogPage'),
  (m) => m.ComplaintCatalogPage
);
const SyndicComplaintsPage = lazyPage(
  () => import('@/features/complaints/pages/SyndicComplaintsPage'),
  (m) => m.SyndicComplaintsPage
);
const SyndicComplaintDetailPage = lazyPage(
  () => import('@/features/complaints/pages/SyndicComplaintDetailPage'),
  (m) => m.SyndicComplaintDetailPage
);
const ParkingRentalDetailPage = lazyPage(
  () => import('@/features/parking-rentals/pages/ParkingRentalDetailPage'),
  (m) => m.ParkingRentalDetailPage
);
const ParkingRentalFormPage = lazyPage(
  () => import('@/features/parking-rentals/pages/ParkingRentalFormPage'),
  (m) => m.ParkingRentalFormPage
);
const DocumentsPage = lazyPage(
  () => import('@/features/documents/pages/DocumentsPage'),
  (m) => m.DocumentsPage
);
const MyProfilePage = lazyPage(
  () => import('@/features/profile/pages/MyProfilePage'),
  (m) => m.MyProfilePage
);
const PollsPage = lazyPage(
  () => import('@/features/polls/pages/PollsPage'),
  (m) => m.PollsPage
);
const PollDetailPage = lazyPage(
  () => import('@/features/polls/pages/PollDetailPage'),
  (m) => m.PollDetailPage
);
const PollsAdminPage = lazyPage(
  () => import('@/features/polls/pages/PollsAdminPage'),
  (m) => m.PollsAdminPage
);
const PollFormPage = lazyPage(
  () => import('@/features/polls/pages/PollFormPage'),
  (m) => m.PollFormPage
);
const PollAdminDetailPage = lazyPage(
  () => import('@/features/polls/pages/PollAdminDetailPage'),
  (m) => m.PollAdminDetailPage
);

/**
 * Casca invisivel acima de todas as rotas. O popup de entrada precisa estar disponivel tanto para
 * as telas publicas quanto para o ProtectedRoute — que pede a conta antes de qualquer casca
 * montar — para que TODO pedido de login seja popup, nunca um desvio para a tela de senha.
 */
function LoginPromptLayout() {
  return (
    <LoginPromptProvider>
      <SessionExpiredPrompt />
      <Outlet />
    </LoginPromptProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <LoginPromptLayout />,
    errorElement: <RouteError />,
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
        handle: REQUIRES_ACCOUNT,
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
