from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager, create_access_token, jwt_required, get_jwt
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timedelta
import random

app = Flask(__name__)
CORS(app)

app.config['SQLALCHEMY_DATABASE_URI'] = 'mysql+mysqlconnector://root:@localhost:3306/sensor_dashboard'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JWT_SECRET_KEY'] = 'uoi-informatics-secret-key-2026'

db = SQLAlchemy(app)
jwt = JWTManager(app)


def require_admin():
    if get_jwt().get("role") != "admin":
        return jsonify({"message": "Απαγορεύεται η πρόσβαση. Απαιτείται ρόλος διαχειριστή."}), 403
    return None


sensor_category = db.Table(
    'sensor_category',
    db.Column('sensor_id', db.Integer, db.ForeignKey('sensor.id', ondelete='CASCADE'), primary_key=True),
    db.Column('category_id', db.Integer, db.ForeignKey('category.id', ondelete='CASCADE'), primary_key=True)
)


class Category(db.Model):
    __tablename__ = 'category'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), unique=True, nullable=False)


class Sensor(db.Model):
    __tablename__ = 'sensor'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.String(200), nullable=True)

    categories = db.relationship(
        'Category',
        secondary=sensor_category,
        backref=db.backref('sensors', lazy='dynamic')
    )

    measurements = db.relationship(
        'Measurement',
        backref='sensor_rel',
        cascade="all, delete-orphan",
        lazy=True
    )


class User(db.Model):
    __tablename__ = 'user'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False)
    role = db.Column(db.String(20), nullable=False)


class Measurement(db.Model):
    __tablename__ = 'measurement'
    id = db.Column(db.Integer, primary_key=True)
    sensor_id = db.Column(db.Integer, db.ForeignKey('sensor.id'), nullable=False)
    value = db.Column(db.Float, nullable=False)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)


@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()

    username = data.get('username')
    password = data.get('password')

    user = User.query.filter_by(username=username).first()

    if user and check_password_hash(user.password, password):
        token = create_access_token(
            identity=user.username,
            additional_claims={"role": user.role}
        )

        return jsonify({
            "access_token": token,
            "token": token,
            "role": user.role,
            "username": user.username,
            "full_name": user.full_name
        }), 200

    return jsonify({"message": "Λάθος στοιχεία σύνδεσης!"}), 401


@app.route('/api/dashboard/stats', methods=['GET'])
@jwt_required()
def get_dashboard_stats():
    total_sensors = Sensor.query.count()
    total_users = User.query.count()
    total_measurements = Measurement.query.count()

    # Υπολογισμός Μέσης Θερμοκρασίας
    avg_temp = db.session.query(db.func.avg(Measurement.value))\
        .join(Sensor, Measurement.sensor_id == Sensor.id)\
        .join(sensor_category, Sensor.id == sensor_category.c.sensor_id)\
        .join(Category, sensor_category.c.category_id == Category.id)\
        .filter(Category.name == 'Θερμοκρασία').scalar() or 0.0

    # Υπολογισμός Μέσης Υγρασίας
    avg_hum = db.session.query(db.func.avg(Measurement.value))\
        .join(Sensor, Measurement.sensor_id == Sensor.id)\
        .join(sensor_category, Sensor.id == sensor_category.c.sensor_id)\
        .join(Category, sensor_category.c.category_id == Category.id)\
        .filter(Category.name == 'Υγρασία').scalar() or 0.0

    return jsonify({
        "total_sensors": total_sensors,
        "total_users": total_users,
        "avg_temp": round(avg_temp, 2),
        "avg_hum": round(avg_hum, 2),
        "total_measurements": total_measurements
    }), 200


@app.route('/api/sensors', methods=['GET'])
@jwt_required()
def get_sensors():
    output = []
    for s in Sensor.query.all():
        count = Measurement.query.filter_by(sensor_id=s.id).count()
        output.append({
            "id": s.id, 
            "name": s.name, 
            "description": s.description, 
            "category": ", ".join([c.name for c in s.categories]) if s.categories else "Χωρίς Κατηγορία", 
            "category_ids": [c.id for c in s.categories],
            "measurements_count": count
        })
    return jsonify(output), 200


@app.route('/api/sensors', methods=['POST'])
@jwt_required()
def add_sensor():
    admin_error = require_admin()
    if admin_error:
        return admin_error

    data = request.get_json()

    category_ids = data.get('category_ids', [])
    if not category_ids:
        return jsonify({"message": "Πρέπει να επιλεγεί τουλάχιστον μία κατηγορία."}), 400

    new_sensor = Sensor(
        name=data['name'],
        description=data.get('description', '')
    )

    for cat_id in category_ids:
        category = Category.query.get(cat_id)
        if category:
            new_sensor.categories.append(category)

    db.session.add(new_sensor)
    db.session.commit()

    return jsonify({"message": "Ο αισθητήρας προστέθηκε!"}), 201


@app.route('/api/sensors/<int:id>', methods=['PUT'])
@jwt_required()
def update_sensor(id):
    admin_error = require_admin()
    if admin_error:
        return admin_error

    data = request.get_json()

    category_ids = data.get('category_ids', [])
    if not category_ids:
        return jsonify({"message": "Πρέπει να επιλεγεί τουλάχιστον μία κατηγορία."}), 400

    sensor = Sensor.query.get_or_404(id)
    sensor.name = data['name']
    sensor.description = data.get('description', '')

    sensor.categories = []

    for cat_id in category_ids:
        category = Category.query.get(cat_id)
        if category:
            sensor.categories.append(category)

    db.session.commit()

    return jsonify({"message": "Ο αισθητήρας ενημερώθηκε!"}), 200


@app.route('/api/sensors/<int:id>', methods=['DELETE'])
@jwt_required()
def delete_sensor(id):
    admin_error = require_admin()
    if admin_error:
        return admin_error

    sensor = Sensor.query.get_or_404(id)
    db.session.delete(sensor)
    db.session.commit()

    return jsonify({"message": "Ο αισθητήρας διαγράφηκε!"}), 200


@app.route('/api/categories', methods=['GET'])
@jwt_required()
def get_categories():
    categories = Category.query.all()

    return jsonify([
        {
            "id": c.id,
            "name": c.name
        }
        for c in categories
    ]), 200


@app.route('/api/users', methods=['GET'])
@jwt_required()
def get_users():
    admin_error = require_admin()
    if admin_error:
        return admin_error

    users = User.query.all()

    return jsonify([
        {
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role
        }
        for u in users
    ]), 200


@app.route('/api/users', methods=['POST'])
@jwt_required()
def create_user():
    admin_error = require_admin()
    if admin_error:
        return admin_error

    data = request.get_json()

    if data['role'] not in ['admin', 'user']:
        return jsonify({"message": "Μη έγκυρος ρόλος χρήστη."}), 400

    new_user = User(
        username=data['username'],
        password=generate_password_hash(data['password']),
        full_name=data['full_name'],
        email=data['email'],
        role=data['role']
    )

    db.session.add(new_user)
    db.session.commit()

    return jsonify({"message": "Ο χρήστης δημιουργήθηκε!"}), 201


@app.route('/api/users/<int:id>', methods=['PUT'])
@jwt_required()
def update_user(id):
    admin_error = require_admin()
    if admin_error:
        return admin_error

    data = request.get_json()
    user = User.query.get_or_404(id)

    if data['role'] not in ['admin', 'user']:
        return jsonify({"message": "Μη έγκυρος ρόλος χρήστη."}), 400

    user.full_name = data['full_name']
    user.email = data['email']
    user.role = data['role']

    if data.get('password'):
        user.password = generate_password_hash(data['password'])

    db.session.commit()

    return jsonify({"message": "Ο χρήστης ενημερώθηκε!"}), 200


@app.route('/api/users/<int:id>', methods=['DELETE'])
@jwt_required()
def delete_user(id):
    admin_error = require_admin()
    if admin_error:
        return admin_error

    user = User.query.get_or_404(id)
    db.session.delete(user)
    db.session.commit()

    return jsonify({"message": "Ο χρήστης διαγράφηκε!"}), 200


@app.route('/api/sensors/<int:id>/measurements', methods=['GET'])
@jwt_required()
def get_sensor_measurements(id):
    resolution = request.args.get('resolution', 'hour')

    sensor = Sensor.query.get_or_404(id)
    measurements = Measurement.query.filter_by(sensor_id=id).order_by(Measurement.timestamp.asc()).all()

    output = []

    for m in measurements:
        if resolution == 'hour':
            time_str = m.timestamp.strftime('%H:%M')
        elif resolution == 'day':
            time_str = m.timestamp.strftime('%d/%m')
        else:
            time_str = m.timestamp.strftime('%B')

        output.append({
            "time": time_str,
            "value": m.value
        })

    return jsonify({
        "sensor": {
            "id": sensor.id,
            "name": sensor.name,
            "description": sensor.description,
            "category": ", ".join([c.name for c in sensor.categories]),
            "category_ids": [c.id for c in sensor.categories]
        },
        "data": output
    }), 200


@app.route('/api/ingest', methods=['POST'])
def ingest_data():
    data = request.get_json()

    sensor_id = data.get('sensor_id')
    value = data.get('value')

    if not sensor_id or value is None:
        return jsonify({"message": "Missing sensor_id or value"}), 400

    sensor = Sensor.query.get(sensor_id)
    if not sensor:
        return jsonify({"message": "Sensor not found"}), 404

    new_measurement = Measurement(
        sensor_id=sensor_id,
        value=value,
        timestamp=datetime.utcnow()
    )

    db.session.add(new_measurement)
    db.session.commit()

    return jsonify({"message": "Η μέτρηση καταγράφηκε αυτόματα!"}), 201


if __name__ == '__main__':
    with app.app_context():
        db.create_all()

        if Category.query.count() == 0:
            cat_temp = Category(name="Θερμοκρασία")
            cat_hum = Category(name="Υγρασία")

            db.session.add_all([cat_temp, cat_hum])
            db.session.commit()

            admin_user = User(
                username="admin",
                password=generate_password_hash("admin123"),
                full_name="Κυπριανός Γκιόκας",
                email="k.gkiokas@uoi.gr",
                role="admin"
            )

            normal_user = User(
                username="user",
                password=generate_password_hash("user123"),
                full_name="Γιάννης Παπαδόπουλος",
                email="john@uoi.gr",
                role="user"
            )

            db.session.add_all([admin_user, normal_user])

            s1 = Sensor(
                name="Αισθητήρας DHT11 Σαλόνι",
                description="Μετρητής θερμοκρασίας και υγρασίας"
            )
            s1.categories.append(cat_temp)
            s1.categories.append(cat_hum)

            s2 = Sensor(
                name="Αισθητήρας Υγρασίας Εδάφους",
                description="Μετρητής υγρασίας γλάστρας"
            )
            s2.categories.append(cat_hum)

            db.session.add_all([s1, s2])
            db.session.commit()

            for i in range(10):
                m1 = Measurement(
                    sensor_id=s1.id,
                    value=round(random.uniform(20.0, 26.0), 1),
                    timestamp=datetime.utcnow() - timedelta(hours=i)
                )

                m2 = Measurement(
                    sensor_id=s2.id,
                    value=round(random.uniform(40.0, 60.0), 1),
                    timestamp=datetime.utcnow() - timedelta(hours=i)
                )

                db.session.add_all([m1, m2])

            db.session.commit()

    app.run(debug=True)