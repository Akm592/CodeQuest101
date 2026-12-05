
import { Link } from 'react-router-dom';
import { Frown } from 'lucide-react';

const NotFoundPage = () => {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 w-screen">
            <div className="flex flex-col items-center">
                <Frown size={64} className="text-muted-foreground mb-4" />
                <h1 className="text-5xl font-bold text-foreground mb-2">404</h1>
                <p className="text-lg text-muted-foreground mb-6">
                    Oops! The page you are looking for doesn't exist.
                </p>
                <Link
                    to="/"
                    className="rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                    Go Home
                </Link>
            </div>
        </div>
    );
};

export default NotFoundPage;
