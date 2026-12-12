#!/bin/sh

if npm run db:setup; then
    exit 0
fi

echo "Automatic db:setup failed. Retrying once after 10 seconds." >&2
sleep 10

npm run db:setup || {
    setup_status=$?
    echo "Automatic db:setup failed again. Check the database container logs." >&2
    exit "$setup_status"
}
