const supabaseUrl = 'https://ukayynhlcdstzweobbcu.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVrYXl5bmhsY2RzdHp3ZW9iYmN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0NzQzNDIsImV4cCI6MjA5NzA1MDM0Mn0.4FwFSJN0UZTvCMaf23J4CVzJmEneR04ftt9GxPOn12U';

// Quando o Supabase é carregado via CDN, ele fica disponível no escopo global (window.supabase)
export const supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
